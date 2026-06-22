import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { drawCompanyPdfHeader, getCompanyBranding } from './companyBranding';

export type JobCardExportData = {
  batchId: string;
  status?: string;
  quantity?: number;
  deliveryChallanNo?: string;
  enquiryRef?: string;
  companyName?: string;
  fabricName?: string;
  colorName?: string;
  assignee?: string;
  inwardWeight?: string;
  quotationNo?: string;
  productionOrderNo?: string;
  poNumber?: string;
  machineLine?: string;
  processRoutes?: string;
  finishRoutes?: string;
};

export type ExportToast = (type: 'success' | 'error', message: string) => void;

export async function exportJobCardToPdf(
  data: JobCardExportData,
  addToast: ExportToast,
): Promise<void> {
  try {
    const doc = new jsPDF();
    const branding = getCompanyBranding();
    const headerEndY = await drawCompanyPdfHeader(doc, branding);

    doc.setFontSize(14);
    doc.setFont('helvetica', 'bold');
    doc.text('Production Job Card', 14, headerEndY + 4);

    doc.setFontSize(10);
    doc.setFont('helvetica', 'normal');
    doc.text(`Batch: ${data.batchId}`, 14, headerEndY + 12);
    if (data.enquiryRef) doc.text(`Enquiry: ${data.enquiryRef}`, 14, headerEndY + 18);

    const rows: string[][] = [
      ['Company', data.companyName || '—'],
      ['Batch status', data.status || '—'],
      ['Quantity (kg)', data.quantity != null ? String(data.quantity) : '—'],
      ['Fabric / color', [data.fabricName, data.colorName].filter(Boolean).join(' / ') || '—'],
      ['Handled by', data.assignee || '—'],
      ['Inward weight', data.inwardWeight || '—'],
      ['Quotation', data.quotationNo || '—'],
      ['Production order', data.productionOrderNo || '—'],
      ['PO number', data.poNumber || '—'],
      ['Delivery DC', data.deliveryChallanNo || '—'],
      ['Machine', data.machineLine || '—'],
      ['Process routes', data.processRoutes || '—'],
      ['Finish routes', data.finishRoutes || '—'],
    ];

    autoTable(doc, {
      startY: headerEndY + 24,
      head: [['Field', 'Value']],
      body: rows,
      theme: 'grid',
      styles: { fontSize: 9, cellPadding: 3 },
      headStyles: { fillColor: [37, 99, 235] },
      columnStyles: { 0: { cellWidth: 45, fontStyle: 'bold' } },
    });

    doc.save(`Job_Card_${data.batchId.replace(/[^a-zA-Z0-9_-]/g, '_')}.pdf`);
    addToast('success', 'Job card PDF downloaded');
  } catch {
    addToast('error', 'Failed to export job card PDF');
  }
}

export function buildJobCardExportData(details: Record<string, unknown>): JobCardExportData {
  const enquiry = details.enquiry as { companyName?: string; id?: number } | undefined;
  const enquiryItem = details.enquiryItem as {
    fabric?: { fabricName?: string };
    color?: { colorName?: string };
    assignee?: { username?: string };
    lineNo?: number;
    enquiryId?: number;
  } | undefined;
  const quotation = details.quotation as { orderNo?: string } | null | undefined;
  const productionOrder = details.productionOrder as {
    orderNo?: string;
    purchaseOrderNumber?: string;
    inwardWeight?: number;
  } | null | undefined;
  const machineMaster = details.machineMaster as {
    machineCode?: string;
    machineName?: string;
  } | null | undefined;
  const lotDetails = details.lotDetails as { inwardWeight?: number } | null | undefined;
  const processRoutesData = (details.processRoutesData as Array<{ routeId?: number; routeName?: string }>) || [];
  const finishRoutesData = (details.finishRoutesData as Array<{ routeId?: number; routeName?: string }>) || [];
  const enquiryItemRaw = enquiryItem as { processRouteIds?: unknown; finishRouteIds?: unknown } | undefined;

  const parseIds = (raw: unknown): number[] => {
    if (raw == null) return [];
    if (Array.isArray(raw)) return raw.map(Number).filter((n) => !Number.isNaN(n));
    if (typeof raw === 'string') {
      try {
        const j = JSON.parse(raw);
        return Array.isArray(j) ? j.map(Number).filter((n) => !Number.isNaN(n)) : [];
      } catch {
        return [];
      }
    }
    return [];
  };

  const procIds = parseIds(enquiryItemRaw?.processRouteIds);
  const finIds = parseIds(enquiryItemRaw?.finishRouteIds);
  const procNames = procIds
    .map((id) => processRoutesData.find((r) => Number(r.routeId) === id)?.routeName)
    .filter(Boolean)
    .join(' → ');
  const finNames = finIds
    .map((id) => finishRoutesData.find((r) => Number(r.routeId) === id)?.routeName)
    .filter(Boolean)
    .join(' → ');

  const eid = Number(enquiry?.id ?? enquiryItem?.enquiryId ?? 0);
  const lineNo = enquiryItem?.lineNo;
  const enquiryRef =
    eid > 0 ? `ENQ${10000 + eid}${lineNo != null ? `-${lineNo}` : ''}` : undefined;

  const inward =
    lotDetails?.inwardWeight ?? productionOrder?.inwardWeight ?? details.quantity;

  const machineLine = machineMaster
    ? [machineMaster.machineCode, machineMaster.machineName].filter(Boolean).join(' — ')
    : undefined;

  return {
    batchId: String(details.batchId ?? '—'),
    status: String(details.status ?? ''),
    quantity: Number(details.quantity ?? 0),
    deliveryChallanNo: String(details.deliveryChallanNo ?? ''),
    enquiryRef,
    companyName: enquiry?.companyName,
    fabricName: enquiryItem?.fabric?.fabricName,
    colorName: enquiryItem?.color?.colorName,
    assignee: enquiryItem?.assignee?.username,
    inwardWeight: inward != null ? `${inward} kg` : undefined,
    quotationNo: quotation?.orderNo,
    productionOrderNo: productionOrder?.orderNo,
    poNumber: productionOrder?.purchaseOrderNumber,
    machineLine,
    processRoutes: procNames || undefined,
    finishRoutes: finNames || undefined,
  };
}
