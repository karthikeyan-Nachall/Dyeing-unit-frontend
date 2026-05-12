import type { ChemicalMaster, DyeMaster } from '../types/types';

export interface UsageItem {
  id: string;
  type: 'chemical' | 'dye';
  itemId: number;
  itemName: string;
  percentage: number;
  quantity: number | '';
  rate: number | '';
}

export interface StageData {
  id: string;
  stageId?: number;
  stageName: string;
  items: UsageItem[];
  collapsed?: boolean;
}

export interface UsageRow {
  usageId?: number;
  stageId: number;
  chemicalId?: number;
  dyeId?: number;
  percentage?: number;
  quantity?: number | null;
  processStage?: { stageName?: string; stageId?: number };
}

export function buildStagesFromChemicalUsages(
  usages: UsageRow[],
  chemicals: ChemicalMaster[],
  dyes: DyeMaster[],
): StageData[] {
  const byStage = new Map<number, UsageRow[]>();
  for (const u of usages) {
    const sid = Number(u.stageId);
    if (!byStage.has(sid)) byStage.set(sid, []);
    byStage.get(sid)!.push(u);
  }
  const out: StageData[] = [];
  for (const [stageId, rows] of byStage) {
    const stageName = rows[0]?.processStage?.stageName || `Stage ${stageId}`;
    const items: UsageItem[] = rows.map((u, idx) => {
      const isChem = u.chemicalId != null && Number(u.chemicalId) > 0;
      const itemId = isChem ? Number(u.chemicalId) : Number(u.dyeId || 0);
      const chem = isChem ? chemicals.find((c) => Number(c.chemicalId) === itemId) : undefined;
      const dye = !isChem ? dyes.find((d) => Number(d.dyeId) === itemId) : undefined;
      const br = isChem ? chem?.baseRate : dye?.baseRate;
      const rate =
        br != null && String(br).trim() !== '' ? Number(br) : ('' as const);
      return {
        id: `u-${u.usageId ?? idx}-${idx}`,
        type: isChem ? ('chemical' as const) : ('dye' as const),
        itemId,
        itemName: isChem ? chem?.chemicalName || '' : dye?.dyeName || '',
        percentage: u.percentage ?? 0,
        quantity: u.quantity ?? ('' as const),
        rate: rate === '' ? '' : rate,
      };
    });
    out.push({
      id: `st-${stageId}`,
      stageId,
      stageName,
      items,
      collapsed: false,
    });
  }
  return out.sort((a, b) => Number(a.stageId || 0) - Number(b.stageId || 0));
}
