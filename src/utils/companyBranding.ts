import type jsPDF from 'jspdf';

export interface CompanySettings {
  id?: number;
  companyName: string;
  address?: string;
  email?: string;
  phone?: string;
  logoUrl?: string;
  tagline?: string;
  termsAndConditions?: string;
  updatedAt?: string;
}

export const DEFAULT_COMPANY_SETTINGS: CompanySettings = {
  companyName: 'Ganapathy Process',
  address: '123 Industrial Area, Tirupur - 641652',
  email: 'contact@Ganapathyprocess.com',
  phone: '',
  tagline: 'Dyeing Architect',
  termsAndConditions: `The fabric swatch provided represents the requested specification.
Tolerances of +/- 5% on dimensions are acceptable.
All tests are conducted under standardized conditions.
Disputes are subject to local jurisdiction.
The card is valid for 30 days from the date of approval.`,
};

let brandingCache: CompanySettings = {...DEFAULT_COMPANY_SETTINGS};

/** Updated by CompanySettingsProvider whenever settings load or save */
export function setCompanyBrandingCache(settings: CompanySettings): void {
  brandingCache = {...DEFAULT_COMPANY_SETTINGS, ...settings};
}

export function getCompanyBranding(): CompanySettings {
  return brandingCache;
}

export function parseTermsLines(text?: string): string[] {
  if (!text?.trim()) {
    return parseTermsLines(DEFAULT_COMPANY_SETTINGS.termsAndConditions);
  }
  return text
    .split(/\r?\n/)
    .map((l) => l.replace(/^\d+\.\s*/, '').trim())
    .filter(Boolean);
}

export function resolveCompanyAssetUrl(url?: string): string | undefined {
  if (!url) return undefined;
  if (url.startsWith('data:') || url.startsWith('http')) return url;
  const base = import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000';
  return `${base.replace(/\/$/, '')}${url.startsWith('/') ? url : `/${url}`}`;
}

export function companyFromAddress(settings: CompanySettings = getCompanyBranding()): string {
  const name = settings.companyName?.trim() || DEFAULT_COMPANY_SETTINGS.companyName;
  const addr = settings.address?.trim();
  if (addr) {
    return addr.toLowerCase().startsWith(name.toLowerCase()) ? addr : `${name}, ${addr}`;
  }
  return name;
}

/** Rows for Excel export header block */
export function companyExcelHeaderRows(
  settings: CompanySettings = getCompanyBranding(),
): string[][] {
  const rows: string[][] = [[settings.companyName || DEFAULT_COMPANY_SETTINGS.companyName]];
  if (settings.address?.trim()) rows.push([settings.address.trim()]);
  const contact: string[] = [];
  if (settings.email?.trim()) contact.push(`Email: ${settings.email.trim()}`);
  if (settings.phone?.trim()) contact.push(`Phone: ${settings.phone.trim()}`);
  if (contact.length) rows.push([contact.join(' · ')]);
  rows.push([]);
  return rows;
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

/** Draw branded header on jsPDF; returns Y position after divider */
export async function drawCompanyPdfHeader(
  doc: jsPDF,
  settings: CompanySettings = getCompanyBranding(),
  startY = 12,
): Promise<number> {
  const pageWidth = doc.internal.pageSize.getWidth();
  let y = startY;

  const logoData = await fetchImageDataUrl(settings.logoUrl);
  if (logoData && !logoData.includes('image/svg')) {
    try {
      doc.addImage(logoData, detectImageFormat(logoData), pageWidth / 2 - 12, y, 24, 12, undefined, 'FAST');
      y += 14;
    } catch {
      /* skip logo */
    }
  }

  doc.setFontSize(16);
  doc.setFont('helvetica', 'bold');
  doc.setTextColor(26, 58, 107);
  doc.text(settings.companyName || DEFAULT_COMPANY_SETTINGS.companyName, pageWidth / 2, y, {
    align: 'center',
  });
  y += 6;
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.setTextColor(0);
  if (settings.address?.trim()) {
    doc.text(settings.address.trim(), pageWidth / 2, y, { align: 'center' });
    y += 5;
  }
  const contact: string[] = [];
  if (settings.email?.trim()) contact.push(`Email: ${settings.email.trim()}`);
  if (settings.phone?.trim()) contact.push(`Phone: ${settings.phone.trim()}`);
  if (contact.length) {
    doc.text(contact.join(' · '), pageWidth / 2, y, { align: 'center' });
    y += 5;
  }
  doc.setDrawColor(200, 200, 200);
  doc.setLineWidth(0.5);
  doc.line(14, y + 2, pageWidth - 14, y + 2);
  return y + 8;
}

export function companyCopyrightText(
  settings: CompanySettings = getCompanyBranding(),
  year = new Date().getFullYear(),
): string {
  return `© ${year} ${settings.companyName || DEFAULT_COMPANY_SETTINGS.companyName}. All rights reserved.`;
}
