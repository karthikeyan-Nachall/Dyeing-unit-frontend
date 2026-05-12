import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import type { MlrRecipeHistory } from '../types/types';
import {
  lineAmountFromRecipeItem,
  chemicalDyeTotalsFromRecipe,
} from './quotationRecipeTotals';

export type QuotationExportToast = (type: 'success' | 'error', message: string) => void;

export type MlrHistoryPdfStageItem = {
  type?: string;
  itemName?: string;
  percentage?: number | string;
  quantity?: number | string;
  rate?: number | string;
  amount?: number;
};

export type MlrHistoryPdfStage = {
  stageName: string;
  stageTotal: number;
  items: MlrHistoryPdfStageItem[];
};

/** Shared derivation for MLR history preview + PDF (single source of truth). */
export function buildMlrHistoryPdfStages(row: MlrRecipeHistory): {
  computedStages: MlrHistoryPdfStage[];
  totalChemicalCost: number;
  totalDyeCost: number;
  grandTotal: number;
} {
  const savedRecipe = (row.recipe as Record<string, unknown>[]) || [];
  const savedBreakdown = (row.costBreakdown as Record<string, unknown>[]) || [];
  const { totalChemicalCost, totalDyeCost } = chemicalDyeTotalsFromRecipe(savedRecipe);
  const computedStages: MlrHistoryPdfStage[] = savedRecipe.map((stage, idx) => {
    const breakdown =
      savedBreakdown.find((cb) => cb.stage === stage.stageName) || savedBreakdown[idx];
    const rawItems = (stage.items as Record<string, unknown>[]) || [];
    const items: MlrHistoryPdfStageItem[] = rawItems.map((item) => ({
      type: String((item as { type?: string }).type ?? ''),
      itemName: String((item as { itemName?: string }).itemName ?? '—'),
      percentage: (item as { percentage?: number | string }).percentage ?? 0,
      quantity: (item as { quantity?: number | string }).quantity ?? 0,
      rate: (item as { rate?: number | string }).rate ?? 0,
      amount: lineAmountFromRecipeItem(item),
    }));
    return {
      stageName: String(stage.stageName ?? ''),
      stageTotal: Number((breakdown as { cost?: number })?.cost || 0),
      items,
    };
  });
  const grandTotal = Number(row.totalCost ?? 0);
  return { computedStages, totalChemicalCost, totalDyeCost, grandTotal };
}

export function exportMlrHistoryRowToPdf(row: MlrRecipeHistory, addToast: QuotationExportToast): void {
  const { computedStages, totalChemicalCost, totalDyeCost, grandTotal } = buildMlrHistoryPdfStages(row);
  exportMlrHistoryToPdf(row, computedStages, { totalChemicalCost, totalDyeCost, grandTotal }, addToast);
}

function formatExportNumber(num: number): string {
  return new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(num);
}

function formatDateDisplay(dateStr?: string): string {
  if (!dateStr) return '—';
  try {
    const d = new Date(dateStr);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return '—';
  }
}

/** PDF export for MLR / master recipe history (same layout engine as order quotation recipe exports). */
export function exportMlrHistoryToPdf(
  row: MlrRecipeHistory,
  computedStages: MlrHistoryPdfStage[],
  totals: { totalChemicalCost: number; totalDyeCost: number; grandTotal: number },
  addToast: QuotationExportToast,
): void {
  try {
    const doc = new jsPDF();
    const pageWidth = doc.internal.pageSize.width;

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
    doc.text('Master Recipe (MLR) Record', 14, 38);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    let y = 45;
    doc.text(`Company: ${row.companyName || '—'}`, 14, y);
    y += 5;
    doc.text(`Fabric: ${row.fabricName || '—'}`, 14, y);
    y += 5;
    doc.text(`Color: ${row.colorName || '—'}`, 14, y);
    y += 5;
    doc.text(`MLR: ${row.mlrCode || '—'}`, 14, y);
    y += 5;
    doc.text(`Saved: ${formatDateDisplay(row.createdAt)}`, 14, y);
    y += 5;
    doc.text(`Saved by: ${row.createdBy || '—'}`, 14, y);

    const tableColumn = ['Stage / Type', 'Item Name', 'Quantity (KG)', 'Rate (Rs)', 'Amount (Rs)'];
    const tableRows: unknown[][] = [];

    computedStages.forEach((stage, sIdx) => {
      if (!stage.items?.length) return;
      tableRows.push([
        {
          content: `${sIdx + 1}. ${stage.stageName}`,
          colSpan: 5,
          styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'left' },
        },
      ]);
      stage.items.forEach((item) => {
        const qty = Number(item.quantity || 0);
        const rate = Number(item.rate || 0);
        const amt = item.amount ?? qty * rate;
        tableRows.push([
          String(item.type ?? '').charAt(0).toUpperCase() + String(item.type ?? '').slice(1),
          String(item.itemName ?? '—'),
          formatExportNumber(qty),
          formatExportNumber(rate),
          formatExportNumber(amt),
        ]);
      });
      tableRows.push([
        {
          content: `${stage.stageName} Total`,
          colSpan: 4,
          styles: { halign: 'right', fontStyle: 'bold' },
        },
        {
          content: formatExportNumber(Number(stage.stageTotal || 0)),
          styles: { halign: 'right', fontStyle: 'bold' },
        },
      ]);
    });

    tableRows.push([
      { content: 'Chemical Total', colSpan: 4, styles: { halign: 'right' } },
      { content: formatExportNumber(totals.totalChemicalCost), styles: { halign: 'right' } },
    ]);
    tableRows.push([
      { content: 'Dye Total', colSpan: 4, styles: { halign: 'right' } },
      { content: formatExportNumber(totals.totalDyeCost), styles: { halign: 'right' } },
    ]);
    tableRows.push([
      {
        content: 'Grand Total',
        colSpan: 4,
        styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] },
      },
      {
        content: formatExportNumber(totals.grandTotal),
        styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] },
      },
    ]);

    autoTable(doc, {
      head: [tableColumn],
      body: tableRows as any[][],
      startY: y + 8,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 4 },
      headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
      columnStyles: {
        2: { halign: 'right' },
        3: { halign: 'right' },
        4: { halign: 'right' },
      },
    });

    const finalY = (doc as { lastAutoTable?: { finalY: number } }).lastAutoTable?.finalY || y + 8;
    doc.setFontSize(8);
    doc.setTextColor(150);
    doc.text(
      `Generated (IST): ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour12: true })}`,
      14,
      finalY + 10,
    );

    doc.save(`MLR_History_${row.id ?? 'record'}.pdf`);
    addToast('success', 'PDF downloaded');
  } catch {
    addToast('error', 'Failed to export PDF');
  }
}
