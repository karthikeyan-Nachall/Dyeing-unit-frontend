import type { SmartChartType } from '@/api/smartChartsClient';

/** Labels for the two axis hints the user enters before generating a chart. */
export type ChartAxisFieldCopy = {
  primaryLabel: string;
  secondaryLabel: string;
  primaryPlaceholder: string;
  secondaryPlaceholder: string;
};

export function chartAxisFieldCopy(chartKind: SmartChartType): ChartAxisFieldCopy {
  switch (chartKind) {
    case 'pie':
      return {
        primaryLabel: 'Categories',
        secondaryLabel: 'Amounts',
        primaryPlaceholder: 'machine, customer, status…',
        secondaryPlaceholder: 'cost, weight, kg…',
      };
    case 'scatter':
      return {
        primaryLabel: 'Labels',
        secondaryLabel: 'Vertical values',
        primaryPlaceholder: 'batch, id…',
        secondaryPlaceholder: 'efficiency, yield…',
      };
    case 'bar':
    case 'line':
    case 'area':
    case 'composed':
      return {
        primaryLabel: 'Along X',
        secondaryLabel: 'Along Y',
        primaryPlaceholder: 'date, machine, shift…',
        secondaryPlaceholder: 'cost, weight, count…',
      };
  }
}

const PRESETS_NEEDING_EXTRA_MEASURES = new Set<string>([
  'line.biaxialHint',
  'line.multiSeries',
  'line.compareTwoLines',
  'area.stacked',
  'area.percent',
  'bar.stacked',
  'bar.biaxial',
]);

export function chartPresetNeedsExtraMeasures(presetId: string): boolean {
  return presetId.length > 0 && PRESETS_NEEDING_EXTRA_MEASURES.has(presetId);
}

/**
 * Parses extra measure hints. One word works with no comma.
 * Rejects sloppy input: trailing/leading comma, empty segments (`a,,b`, `a,`).
 */
export function parseCommaSeparatedColumnNames(raw: string): string[] {
  const t = raw.trim();
  if (!t) return [];
  const parts = t.split(',').map((s) => s.trim());
  if (parts.some((p) => p === '')) return [];
  return parts.slice(0, 16);
}
