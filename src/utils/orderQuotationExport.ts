import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { ColorMaster, CustomerMaster, Order } from '../types/types';

export function formatDateForQuotationExport(dateStr?: string): string {
  if (!dateStr) return '—';
  return new Date(dateStr).toLocaleDateString('en-GB', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
  });
}

export function formatExportNumber(num: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function normalizeColorIds(raw: unknown): number[] {
  if (!raw) return [];
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => Number(x)).filter((n) => !Number.isNaN(n));
}

export function orderColorIds(o: Order): number[] {
  const fromField = normalizeColorIds((o as Order).colorMasterIds);
  if (fromField.length) return fromField;
  const single = o.mlrMaster?.colorMasterId;
  return single != null ? [Number(single)] : [];
}

export function colorNamesForOrder(o: Order, colorList: ColorMaster[]): string {
  const ids = orderColorIds(o);
  if (!ids.length) return o.mlrMaster?.colorMaster?.colorName || '—';
  const names = ids
    .map((id) => (colorList || []).find((c) => c.colorMasterId === id)?.colorName)
    .filter(Boolean) as string[];
  return names.length ? names.join(', ') : o.mlrMaster?.colorMaster?.colorName || '—';
}

export type QuotationExportToast = (type: 'success' | 'error', message: string) => void;

export function exportOrderQuotationToExcel(
  order: Order,
  customers: CustomerMaster[],
  colors: ColorMaster[],
  addToast: QuotationExportToast,
): void {
  try {
    const savedRecipe = (order.recipe as Record<string, unknown>[]) || [];
    const savedBreakdown = (order.costBreakdown as Record<string, unknown>[]) || [];
    const customerName =
      order.customer?.customerName ||
      customers.find((c) => c.customerId === order.customerId)?.customerName ||
      'N/A';
    const colorName = order.mlrMaster?.colorMaster?.colorName || colorNamesForOrder(order, colors);
    const mlrCode = order.mlrMaster?.mlrCode || 'N/A';

    const wsData: (string | number)[][] = [
      ['Ganapathy Process'],
      ['123 Industrial Area, Tirupur - 641652'],
      ['Email: contact@Ganapathyprocess.com'],
      [],
      ['MLR Calculation Recipe'],
      [`Customer: ${customerName}`],
      [`Fabric: ${order.fabricType || '—'}`],
      [`Color: ${colorName}`],
      [`MLR No: ${mlrCode}`],
      [`Date: ${formatDateForQuotationExport(order.createdAt)}`],
      [],
      ['Stage / Type', 'Item Name', 'Quantity (KG)', 'Rate (Rs)', 'Amount (Rs)'],
    ];

    savedRecipe.forEach((stage, sIdx) => {
      wsData.push([`${sIdx + 1}. ${String(stage.stageName ?? '')}`]);
      const breakdown =
        savedBreakdown.find((cb) => cb.stage === stage.stageName) || savedBreakdown[sIdx];

      ((stage.items as Record<string, unknown>[]) || []).forEach((item: Record<string, unknown>) => {
        wsData.push([
          String(item.type ?? '').charAt(0).toUpperCase() + String(item.type ?? '').slice(1),
          String(item.itemName ?? '—'),
          Number(item.quantity || 0),
          Number(item.rate || 0),
          Number(
            item.amount ||
              Number(item.quantity || 0) * Number(item.rate || 0),
          ),
        ]);
      });

      wsData.push(['', '', '', 'Stage Total', Number(breakdown?.cost || 0)]);
      wsData.push([]);
    });

    wsData.push(['', '', '', 'Grand Total', Number(order.totalCost || 0)]);

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 25 }, { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 20 }];

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Quotation');
    XLSX.writeFile(wb, `Quotation_${order.orderNo || 'Recipe'}.xlsx`);
    addToast('success', 'Exported to Excel successfully!');
  } catch {
    addToast('error', 'Failed to export to Excel');
  }
}

export function exportOrderQuotationToPdf(
  order: Order,
  customers: CustomerMaster[],
  colors: ColorMaster[],
  addToast: QuotationExportToast,
): void {
  try {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;
    const customerName =
      order.customer?.customerName ||
      customers.find((c) => c.customerId === order.customerId)?.customerName ||
      'N/A';
    const colorName = order.mlrMaster?.colorMaster?.colorName || colorNamesForOrder(order, colors);
    const mlrCode = order.mlrMaster?.mlrCode || 'N/A';

    doc.setFontSize(16);
    doc.setFont('helvetica', 'bold');
    doc.text('Ganapathy Process', pageWidth / 2, 15, { align: 'center' });

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text('123 Industrial Area, Tirupur - 641652', pageWidth / 2, 21, { align: 'center' });
    doc.text('Email: contact@Ganapathyprocess.com', pageWidth / 2, 26, { align: 'center' });

    doc.setDrawColor(200, 200, 200);
    doc.setLineWidth(0.5);
    doc.line(14, 30, pageWidth - 14, 30);

    doc.setFontSize(12);
    doc.setFont('helvetica', 'bold');
    doc.text('MLR Calculation Recipe', 14, 38);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Customer: ${customerName}`, 14, 45);
    doc.text(`Fabric: ${order.fabricType || '—'}`, 14, 50);
    doc.text(`Color: ${colorName}`, 14, 55);
    doc.text(`MLR No: ${mlrCode}`, 14, 60);
    doc.text(`Quo No: ${order.orderNo || '—'}`, pageWidth - 60, 45);
    doc.text(`Date: ${formatDateForQuotationExport(order.createdAt)}`, pageWidth - 60, 50);

    const tableColumn = ['Stage / Type', 'Item Name', 'Quantity (KG)', 'Rate (Rs)', 'Amount (Rs)'];
    const tableRows: unknown[][] = [];

    const savedRecipe = (order.recipe as Record<string, unknown>[]) || [];
    const savedBreakdown = (order.costBreakdown as Record<string, unknown>[]) || [];

    savedRecipe.forEach((stage, sIdx) => {
      tableRows.push([
        {
          content: `${sIdx + 1}. ${String(stage.stageName ?? '')}`,
          colSpan: 5,
          styles: { fillColor: [226, 232, 240], fontStyle: 'bold' },
        },
      ]);

      const breakdown =
        savedBreakdown.find((cb) => cb.stage === stage.stageName) || savedBreakdown[sIdx];

      ((stage.items as Record<string, unknown>[]) || []).forEach((item: Record<string, unknown>) => {
        tableRows.push([
          String(item.type ?? '')
            .charAt(0)
            .toUpperCase() + String(item.type ?? '').slice(1),
          String(item.itemName ?? '—'),
          formatExportNumber(Number(item.quantity || 0)),
          formatExportNumber(Number(item.rate || 0)),
          formatExportNumber(
            Number(
              item.amount ||
                Number(item.quantity || 0) * Number(item.rate || 0),
            ),
          ),
        ]);
      });

      tableRows.push([
        {
          content: `${String(stage.stageName ?? '')} Total`,
          colSpan: 4,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: formatExportNumber(Number(breakdown?.cost || 0)),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ]);
    });

    tableRows.push([
      {
        content: 'Grand Total Cost',
        colSpan: 4,
        styles: {
          halign: 'right',
          fontStyle: 'bold',
          fillColor: [254, 243, 199],
          textColor: [146, 64, 14],
        },
      },
      {
        content: formatExportNumber(Number(order.totalCost || 0)),
        styles: {
          halign: 'right',
          fontStyle: 'bold',
          fillColor: [254, 243, 199],
          textColor: [146, 64, 14],
        },
      },
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows as never[][],
      startY: 70,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [26, 58, 107], textColor: [255, 255, 255] },
    });

    doc.save(`Quotation_${order.orderNo || 'Recipe'}.pdf`);
    addToast('success', 'Exported to PDF successfully!');
  } catch (err) {
    console.error(err);
    addToast('error', 'Failed to export to PDF');
  }
}
