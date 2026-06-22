import jsPDF from 'jspdf';
import type { LabCard } from '../types/types';
import {
  companyFromAddress,
  getCompanyBranding,
  parseTermsLines,
  resolveCompanyAssetUrl,
} from './companyBranding';

export type LabCardPdfToast = (type: 'success' | 'error', message: string) => void;

function formatEnquiryIdDisplay(enquiryId: number): string {
  return `ENQ${10000 + enquiryId}`;
}

function formatDate(val?: string): string {
  if (!val) return '—';
  try {
    const d = new Date(val);
    if (isNaN(d.getTime())) return '—';
    return d.toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

async function fetchImageDataUrl(url?: string): Promise<string | null> {
  const resolved = resolveCompanyAssetUrl(url);
  if (!resolved) return null;
  if (resolved.startsWith('data:')) return resolved;
  try {
    const res = await fetch(resolved, { credentials: 'include' });
    if (!res.ok) return null;
    const blob = await res.blob();
    return await new Promise((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result as string);
      reader.onerror = () => resolve(null);
      reader.readAsDataURL(blob);
    });
  } catch {
    return null;
  }
}

function detectImageFormat(dataUrl: string): 'JPEG' | 'PNG' | 'WEBP' {
  if (dataUrl.includes('image/png')) return 'PNG';
  if (dataUrl.includes('image/webp')) return 'WEBP';
  return 'JPEG';
}

/** A4 portrait Lab Card PDF — layout aligned with on-screen preview */
export async function exportLabCardToPdf(
  card: LabCard,
  addToast: LabCardPdfToast,
): Promise<void> {
  try {
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
    const branding = getCompanyBranding();
    const terms = parseTermsLines(branding.termsAndConditions);
    const fromAddress = companyFromAddress(branding);
    const pageW = doc.internal.pageSize.getWidth();
    const margin = 14;
    const innerW = pageW - margin * 2;
    let y = margin;

    const drawCell = (
      x: number,
      cy: number,
      w: number,
      h: number,
      label: string,
      value: string,
    ) => {
      doc.setDrawColor(0);
      doc.setLineWidth(0.2);
      doc.rect(x, cy, w, h);
      doc.setFont('times', 'bold');
      doc.setFontSize(9);
      doc.text(label, x + 2, cy + 5);
      doc.setFont('times', 'normal');
      const lines = doc.splitTextToSize(value, w - 4);
      doc.text(lines, x + 2, cy + 10);
    };

    // Gold double border effect
    doc.setDrawColor(201, 162, 39);
    doc.setLineWidth(0.8);
    doc.rect(margin, y, innerW, 255);
    doc.setLineWidth(0.3);
    doc.rect(margin + 2, y + 2, innerW - 4, 251);
    y += 8;

    // Header with logo + company name from settings
    const logoData = await fetchImageDataUrl(branding.logoUrl);
    if (logoData && !logoData.includes('image/svg')) {
      try {
        doc.addImage(logoData, detectImageFormat(logoData), pageW / 2 - 12, y, 24, 12, undefined, 'FAST');
        y += 14;
      } catch {
        /* skip */
      }
    }
    doc.setFont('times', 'bold');
    doc.setFontSize(22);
    doc.setTextColor(26, 58, 107);
    doc.text((branding.companyName || 'Company').toUpperCase(), pageW / 2, y + 8, { align: 'center' });
    doc.setFontSize(12);
    doc.setTextColor(0);
    doc.text('LAB CARD', pageW / 2, y + 16, { align: 'center' });
    y += 22;
    doc.setDrawColor(0);
    doc.line(margin + 4, y, margin + innerW - 4, y);
    y += 4;

    const colW = innerW / 2 - 4;
    const rowH = 12;
    const xL = margin + 4;
    const xR = margin + 4 + colW + 4;

    drawCell(xL, y, colW, rowH, 'FROM:', fromAddress);
    drawCell(xR, y, colW, rowH, 'TO:', card.customerName || 'Customer Name');
    y += rowH;
    drawCell(xL, y, colW, rowH, '', '');
    drawCell(xR, y, colW, rowH, 'ADDRESS:', card.customerAddress || '—');
    y += rowH;
    drawCell(xL, y, colW / 2, rowH, 'P.O. NO:', card.poNo || 'LOT');
    drawCell(xL + colW / 2, y, colW / 2 + 4, rowH, 'ENQ ID:', formatEnquiryIdDisplay(card.enquiryId));
    y += rowH;
    drawCell(xL, y, colW / 2, rowH, 'DC NO:', card.dcNo || '—');
    drawCell(xL + colW / 2, y, colW / 2 + 4, rowH, 'ENQ SUB ID:', card.enquirySubRef);
    y += rowH;
    drawCell(xL, y, colW / 2, rowH, 'DC Date:', formatDate(card.dcDate));
    drawCell(xL + colW / 2, y, colW / 2 + 4, rowH, 'Created Date:', formatDate(card.createdAt));
    y += rowH;
    drawCell(xL, y, colW / 2, rowH, 'FABRIC:', card.fabric || '—');
    drawCell(xL + colW / 2, y, colW / 2 + 4, rowH, 'COLOR:', card.color || '—');
    y += rowH;
    if (card.mlrCode) {
      drawCell(xL, y, innerW - 8, rowH, 'MLR REF:', card.mlrCode);
      y += rowH;
    }

    const bodyH = 62;
    const sampleW = (innerW - 8) * 0.55;
    const obsW = innerW - 8 - sampleW;
    doc.rect(xL, y, sampleW, bodyH);
    doc.rect(xL + sampleW, y, obsW, bodyH);
    doc.setFont('times', 'bold');
    doc.setFontSize(9);
    doc.text('SAMPLE FABRIC', xL + sampleW / 2, y + 5, { align: 'center' });
    doc.text('OBSERVATION', xL + sampleW + obsW / 2, y + 5, { align: 'center' });
    doc.line(xL, y + 7, xL + sampleW, y + 7);
    doc.line(xL + sampleW, y + 7, xL + innerW - 4, y + 7);

    const sampleData = await fetchImageDataUrl(card.sampleImageUrl);
    if (sampleData) {
      try {
        doc.addImage(
          sampleData,
          detectImageFormat(sampleData),
          xL + 6,
          y + 12,
          sampleW - 12,
          bodyH - 18,
          undefined,
          'FAST',
        );
      } catch {
        doc.setFont('times', 'italic');
        doc.setFontSize(9);
        doc.text('Actual Swatch Attached', xL + sampleW / 2, y + bodyH / 2, {
          align: 'center',
        });
      }
    } else {
      doc.setFont('times', 'italic');
      doc.setFontSize(9);
      doc.text('Actual Swatch Attached', xL + sampleW / 2, y + bodyH / 2, {
        align: 'center',
      });
    }

    doc.setFont('times', 'normal');
    doc.setFontSize(9);
    const obsLines = doc.splitTextToSize(
      card.observation?.trim() || 'Actual Swatch Attached.',
      obsW - 6,
    );
    doc.text(obsLines, xL + sampleW + 3, y + 14);
    y += bodyH;

    const apprH = 22;
    doc.rect(xL, y, colW, apprH);
    doc.rect(xR, y, colW, apprH);
    doc.setFont('times', 'bold');
    doc.setFontSize(8);
    doc.text('APPROVED BY', xL + 2, y + 5);
    doc.text('SIGNATURE & DATE', xR + 2, y + 5);
    doc.setFont('times', 'normal');
    doc.setFontSize(10);
    doc.text(card.approvedBy || '—', xL + 2, y + 12);

    const sigData = await fetchImageDataUrl(card.signatureImageUrl);
    if (sigData) {
      try {
        doc.addImage(
          sigData,
          detectImageFormat(sigData),
          xR + 2,
          y + 8,
          40,
          10,
          undefined,
          'FAST',
        );
      } catch {
        /* skip */
      }
    }
    doc.setFontSize(9);
    doc.text(formatDate(card.approvalDate), xR + 2, y + apprH - 3);
    y += apprH + 4;

    doc.setFont('times', 'bold');
    doc.setFontSize(8);
    doc.text('TERMS AND CONDITIONS', xL, y);
    y += 4;
    doc.setFont('times', 'normal');
    doc.setFontSize(7);
    terms.forEach((t, i) => {
      const lines = doc.splitTextToSize(`${i + 1}. ${t}`, innerW - 8);
      doc.text(lines, xL + 2, y);
      y += lines.length * 3.2;
    });

    doc.save(`${card.labCardNo || 'LabCard'}.pdf`);
    addToast('success', 'Lab Card PDF downloaded');
  } catch (err) {
    console.error(err);
    addToast('error', 'Failed to generate Lab Card PDF');
  }
}

export async function exportLabCardToPdfAndMarkGenerated(
  card: LabCard,
  addToast: LabCardPdfToast,
  onStatusUpdate?: (id: number) => void,
): Promise<void> {
  await exportLabCardToPdf(card, addToast);
  if (card.id) {
    onStatusUpdate?.(card.id);
  }
}
