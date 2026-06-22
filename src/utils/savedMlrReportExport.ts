import * as XLSX from 'xlsx';
import type { EnquiryItemSavedMlr, FinishRoute, MlrRecipeHistory, ProcessRoute } from '../types/types';
import { chemicalDyeTotalsFromRecipe } from './quotationRecipeTotals';
import { exportMlrHistoryRowToPdf } from './mlrHistoryPdf';
import { companyExcelHeaderRows, getCompanyBranding } from './companyBranding';

export type ExportToast = (type: 'success' | 'error', message: string) => void;

export function sumRouteRates(
  routeIds: number[] | undefined,
  routes: Array<{ routeId?: number; rate?: number }>,
): number {
  return (routeIds ?? []).reduce((sum, id) => {
    const r = routes.find((x) => Number(x.routeId) === Number(id));
    return sum + Number(r?.rate ?? 0);
  }, 0);
}

export function computeSavedMlrGrandTotal(
  saved: EnquiryItemSavedMlr,
  processRoutes: ProcessRoute[],
  finishRoutes: FinishRoute[],
): {
  totalChemicalCost: number;
  totalDyeCost: number;
  totalProcessRouteCost: number;
  totalFinishRouteCost: number;
  grandTotal: number;
} {
  const recipe = (saved.recipe as Record<string, unknown>[]) || [];
  const { totalChemicalCost, totalDyeCost } = chemicalDyeTotalsFromRecipe(recipe);
  const totalProcessRouteCost = sumRouteRates(saved.processRouteIds, processRoutes);
  const totalFinishRouteCost = sumRouteRates(saved.finishRouteIds, finishRoutes);
  const grandTotal =
    totalChemicalCost + totalDyeCost + totalProcessRouteCost + totalFinishRouteCost;
  return {
    totalChemicalCost,
    totalDyeCost,
    totalProcessRouteCost,
    totalFinishRouteCost,
    grandTotal,
  };
}

export function savedMlrToHistoryRow(
  saved: EnquiryItemSavedMlr,
  meta: {
    companyName?: string;
    fabricName?: string;
    colorName?: string;
    mlrCode?: string;
    grandTotal?: number;
  },
): MlrRecipeHistory {
  return {
    id: saved.id,
    customerId: saved.customerId,
    fabricId: undefined,
    colorMasterId: undefined,
    mlrId: saved.mlrId,
    companyName: meta.companyName,
    fabricName: meta.fabricName,
    colorName: meta.colorName,
    mlrCode: meta.mlrCode,
    recipe: saved.recipe,
    costBreakdown: saved.costBreakdown,
    totalCost: meta.grandTotal ?? saved.totalCost,
    createdAt: saved.createdAt,
    updatedAt: saved.updatedAt,
  } as MlrRecipeHistory;
}

export function exportSavedMlrToPdf(
  saved: EnquiryItemSavedMlr,
  meta: Parameters<typeof savedMlrToHistoryRow>[1],
  addToast: ExportToast,
): void {
  const row = savedMlrToHistoryRow(saved, meta);
  exportMlrHistoryRowToPdf(row, addToast);
}

export function exportSavedMlrToExcel(
  saved: EnquiryItemSavedMlr,
  meta: {
    companyName?: string;
    fabricName?: string;
    colorName?: string;
    mlrCode?: string;
  },
  totals: ReturnType<typeof computeSavedMlrGrandTotal>,
  addToast: ExportToast,
): void {
  try {
    const wsData: unknown[][] = [];
    const branding = getCompanyBranding();
    wsData.push(...companyExcelHeaderRows(branding).map((row) =>
      row.length === 1 ? [...row, '', '', '', '', ''] : row,
    ));
    wsData.push(['Selected MLR — Rate Calculation', '', '', '', '', '']);
    wsData.push([
      'Customer:',
      meta.companyName || '—',
      '',
      'Color:',
      meta.colorName || '—',
      'MLR:',
      meta.mlrCode || '—',
    ]);
    wsData.push([]);

    const recipe = (saved.recipe as Array<{ stageName?: string; items?: Array<Record<string, unknown>> }>) || [];
    wsData.push(['Stage Name', 'Type', 'Item Name', 'Quantity (KG)', 'Rate (Rs)', 'Amount (Rs)']);
    recipe.forEach((stage, sIdx) => {
      wsData.push([`${sIdx + 1}. ${stage.stageName ?? 'Stage'}`]);
      (stage.items ?? []).forEach((item) => {
        const qty = Number(item.quantity ?? 0);
        const rate = Number(item.rate ?? 0);
        wsData.push([
          '',
          String(item.type ?? ''),
          String(item.itemName ?? '—'),
          qty,
          rate,
          qty * rate,
        ]);
      });
      wsData.push([]);
    });

    wsData.push(['', '', '', '', 'Chemical Total', totals.totalChemicalCost]);
    wsData.push(['', '', '', '', 'Dye Total', totals.totalDyeCost]);
    wsData.push(['', '', '', '', 'Process Routes', totals.totalProcessRouteCost]);
    wsData.push(['', '', '', '', 'Finish Routes', totals.totalFinishRouteCost]);
    wsData.push(['', '', '', '', 'Grand Total', totals.grandTotal]);

    const ws = XLSX.utils.aoa_to_sheet(wsData);
    ws['!cols'] = [{ wch: 25 }, { wch: 15 }, { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 20 }];
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Saved MLR');
    XLSX.writeFile(wb, `Saved_MLR_${meta.mlrCode || saved.mlrId}.xlsx`);
    addToast('success', 'Saved MLR exported to Excel');
  } catch {
    addToast('error', 'Failed to export saved MLR to Excel');
  }
}
