import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawCompanyPdfHeader, getCompanyBranding } from './companyBranding';
import { formatExportNumber } from './orderQuotationExport';

export type DeliveryBatchRow = {
  batchId: string;
  deliveryChallanNo?: string;
  quantity: number;
  status?: string;
  fabricType?: string;
  colorName?: string;
  processRoutes?: string;
  finishRoutes?: string;
  lineAmount?: number;
};

export type DeliveryContext = {
  enquiryId: number;
  enquiryItemId: number;
  enquiryRef: string;
  enquirySubRef: string;
  orderId?: number;
  orderNo?: string;
  labCardNo?: string;
  purchaseOrderNumber?: string;
  customerName?: string;
  customerAddress?: string;
  companyName?: string;
  companyAddress?: string;
  companyEmail?: string;
  companyPhone?: string;
  fabricType?: string;
  colorName?: string;
  processRoutes?: string;
  finishRoutes?: string;
  totalAmount?: number;
  amountInWords?: string;
  deliveryChallanNumbers?: string;
  allBatchesDelivered: boolean;
  batches: DeliveryBatchRow[];
  invoice?: {
    id?: number;
    invoiceNo?: string;
    createdAt?: string;
  } | null;
};

export type InvoiceExportToast = (type: 'success' | 'error', message: string) => void;

export async function exportDeliveryInvoiceToPdf(
  ctx: DeliveryContext,
  addToast: InvoiceExportToast,
): Promise<void> {
  try {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const branding = getCompanyBranding();
    let y = await drawCompanyPdfHeader(doc, branding, 12);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('TAX INVOICE', doc.internal.pageSize.getWidth() / 2, y, { align: 'center' });
    y += 8;

    const invoiceNo = ctx.invoice?.invoiceNo ?? '—';
    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Invoice No: ${invoiceNo}`, 14, y);
    doc.text(
      `Date: ${new Date(ctx.invoice?.createdAt ?? Date.now()).toLocaleDateString('en-GB')}`,
      doc.internal.pageSize.getWidth() - 14,
      y,
      { align: 'right' },
    );
    y += 6;
    if (ctx.labCardNo) {
      doc.text(`Lab Card No: ${ctx.labCardNo}`, 14, y);
      y += 5;
    }
    if (ctx.purchaseOrderNumber) {
      doc.text(`Purchase Order: ${ctx.purchaseOrderNumber}`, 14, y);
      y += 5;
    }

    y += 2;
    doc.setFont('helvetica', 'bold');
    doc.text('From:', 14, y);
    doc.setFont('helvetica', 'normal');
    doc.text(ctx.companyName || branding.companyName, 14, y + 5);
    const fromLines = doc.splitTextToSize(
      ctx.companyAddress || branding.address || '',
      85,
    ) as string[];
    doc.text(fromLines, 14, y + 10);

    doc.setFont('helvetica', 'bold');
    doc.text('To:', 110, y);
    doc.setFont('helvetica', 'normal');
    doc.text(ctx.customerName || 'Customer', 110, y + 5);
    const toLines = doc.splitTextToSize(ctx.customerAddress || '—', 85) as string[];
    doc.text(toLines, 110, y + 10);

    y += Math.max(fromLines.length, toLines.length) * 5 + 18;

    const metaRows = [
      ['Enquiry ID', ctx.enquiryRef],
      ['Enquiry Sub ID', ctx.enquirySubRef],
      ['Order ID', ctx.orderNo ?? (ctx.orderId ? String(ctx.orderId) : '—')],
      ['Approved Lab Card', ctx.labCardNo ?? '—'],
      ['Purchase Order', ctx.purchaseOrderNumber ?? '—'],
      ['Delivery Challan(s)', ctx.deliveryChallanNumbers || '—'],
    ];

    autoTable(doc, {
      startY: y,
      head: [['Field', 'Value']],
      body: metaRows,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 2 },
      headStyles: { fillColor: [37, 99, 235] },
      margin: { left: 14, right: 14 },
    });

    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 8;

    autoTable(doc, {
      startY: y,
      head: [['Fabric Type', 'Color', 'Process Routes', 'Finish Routes', 'Total Amount (Rs)']],
      body: [
        [
          ctx.fabricType ?? '—',
          ctx.colorName ?? '—',
          ctx.processRoutes ?? '—',
          ctx.finishRoutes ?? '—',
          formatExportNumber(Number(ctx.totalAmount ?? 0)),
        ],
      ],
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [37, 99, 235] },
      margin: { left: 14, right: 14 },
    });

    y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;

    if (ctx.batches.length > 0) {
      autoTable(doc, {
        startY: y,
        head: [['Batch ID', 'Delivery Challan', 'Qty (kg)', 'Status', 'Amount (Rs)']],
        body: ctx.batches.map((b) => [
          b.batchId,
          b.deliveryChallanNo ?? '—',
          formatExportNumber(Number(b.quantity ?? 0)),
          b.status ?? '—',
          formatExportNumber(Number(b.lineAmount ?? 0)),
        ]),
        theme: 'striped',
        styles: { fontSize: 8, cellPadding: 2 },
        margin: { left: 14, right: 14 },
      });
      y = (doc as jsPDF & { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 10;
    }

    doc.setFont('helvetica', 'bold');
    doc.text(
      `Total Amount: Rs. ${formatExportNumber(Number(ctx.totalAmount ?? 0))}`,
      14,
      y,
    );
    y += 6;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    const words = doc.splitTextToSize(
      `Amount in words: ${ctx.amountInWords ?? '—'}`,
      doc.internal.pageSize.getWidth() - 28,
    ) as string[];
    doc.text(words, 14, y);

    doc.save(`${invoiceNo || 'invoice'}.pdf`);
    addToast('success', 'Invoice PDF downloaded');
  } catch {
    addToast('error', 'Failed to export invoice PDF');
  }
}
