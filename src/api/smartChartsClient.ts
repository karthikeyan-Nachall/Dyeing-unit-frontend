import axios from 'axios';
import { SMART_CHARTS_API_KEY, SMART_CHARTS_BASE_URL } from '@/lib/constants';

export const smartChartsClient = axios.create({
  baseURL: SMART_CHARTS_BASE_URL || undefined,
  headers: {
    'Content-Type': 'application/json',
    ...(SMART_CHARTS_API_KEY ? { 'X-API-Key': SMART_CHARTS_API_KEY } : {}),
  },
});

/** Matches Archive `chartKinds` / `/generate-chart` variants. */
export type SmartChartType =
  | 'bar'
  | 'line'
  | 'area'
  | 'pie'
  | 'composed'
  | 'scatter';

export const SMART_CHART_TYPE_OPTIONS: { value: SmartChartType; label: string }[] = [
  { value: 'bar', label: 'Bar' },
  { value: 'line', label: 'Line' },
  { value: 'area', label: 'Area' },
  { value: 'pie', label: 'Pie' },
  { value: 'composed', label: 'Composed (area + line)' },
  { value: 'scatter', label: 'Scatter' },
];

/** Preset ids match Archive `CHART_RENDER_PRESETS` (`chartRenderSpec.ts`). Empty string = server default for that chart family. */
export type SmartChartPresetId = string;

/** One selectable variant row per chart family (preset id + label). Optional tooltip for SQL/data hints. */
export type SmartChartGalleryOption = {
  id: SmartChartPresetId;
  label: string;
  chartKind: SmartChartType;
  /** Native tooltip on the option (e.g. SQL needs extra numeric columns). */
  hint?: string;
};

/** @deprecated Use `SmartChartGalleryOption`. */
export type SmartChartPresetOption = SmartChartGalleryOption;

/** Variant presets implemented by the Smart Charts server (`chartPreset`). */
export const SMART_CHART_GALLERY_OPTIONS: SmartChartGalleryOption[] = [
  // —— LineChart —
  { id: '', label: 'Simple Line Chart', chartKind: 'line' },
  { id: 'line.tiny', label: 'Tiny Line Chart', chartKind: 'line' },
  { id: 'line.dashed', label: 'Dashed Line Chart', chartKind: 'line' },
  { id: 'line.vertical', label: 'Vertical Line Chart', chartKind: 'line' },
  {
    id: 'line.biaxialHint',
    label: 'Biaxial Line Chart',
    chartKind: 'line',
    hint: 'Needs a second numeric column in your SQL result.',
  },
  {
    id: 'line.verticalDomain',
    label: 'Vertical Line Chart With Specified Domain',
    chartKind: 'line',
  },
  { id: 'line.connectNulls', label: 'Line Chart Connect Nulls', chartKind: 'line' },
  { id: 'line.xPadding', label: 'Line Chart With X Axis Padding', chartKind: 'line' },
  { id: 'line.referenceZero', label: 'Line Chart With Reference Lines', chartKind: 'line' },
  { id: 'line.customDot', label: 'Customized Dot Line Chart', chartKind: 'line' },
  {
    id: 'line.multiSeries',
    label: 'Line Chart Has Multi Series',
    chartKind: 'line',
    hint: 'Needs a second numeric column in your SQL result.',
  },
  { id: 'line.axisInterval', label: 'Line Chart Axis Interval', chartKind: 'line' },
  { id: 'line.negReference', label: 'Line Chart Negative Values With Reference Lines', chartKind: 'line' },
  {
    id: 'line.compareTwoLines',
    label: 'Compare Two Lines',
    chartKind: 'line',
    hint: 'Needs a second numeric column in your SQL result.',
  },

  // —— AreaChart —
  { id: '', label: 'Simple Area Chart', chartKind: 'area' },
  {
    id: 'area.stacked',
    label: 'Stacked Area Chart',
    chartKind: 'area',
    hint: 'Needs multiple numeric columns in your SQL result.',
  },
  { id: 'area.connectNulls', label: 'Area Chart Connect Nulls', chartKind: 'area' },
  { id: 'area.cardinal', label: 'Cardinal Area Chart', chartKind: 'area' },
  { id: 'area.percent', label: 'Percent Area Chart', chartKind: 'area' },
  { id: 'area.tiny', label: 'Tiny Area Chart', chartKind: 'area' },

  // —— BarChart —
  { id: 'bar.tiny', label: 'Tiny Bar Chart', chartKind: 'bar' },
  { id: '', label: 'Simple Bar Chart', chartKind: 'bar' },
  {
    id: 'bar.stacked',
    label: 'Stacked Bar Chart',
    chartKind: 'bar',
    hint: 'Needs multiple numeric columns in your SQL result.',
  },
  { id: 'bar.mixSign', label: 'Positive and Negative Bar Chart', chartKind: 'bar' },
  { id: 'bar.minHeight', label: 'Bar Chart With Min Height', chartKind: 'bar' },
  { id: 'bar.stackedBySign', label: 'Bar Chart Stacked By Sign', chartKind: 'bar' },
  {
    id: 'bar.biaxial',
    label: 'Biaxial Bar Chart',
    chartKind: 'bar',
    hint: 'Needs a second numeric column in your SQL result.',
  },
  { id: 'bar.vertical', label: 'Horizontal bars', chartKind: 'bar' },

  // —— ComposedChart —
  { id: '', label: 'Line Bar Area Composed Chart', chartKind: 'composed' },
  { id: 'composed.sameData', label: 'Same Data Composed Chart', chartKind: 'composed' },
  { id: 'composed.vertical', label: 'Vertical Composed Chart', chartKind: 'composed' },

  // —— ScatterChart —
  { id: '', label: 'Simple Scatter Chart', chartKind: 'scatter' },
  { id: 'scatter.bubble', label: 'Bubble Chart', chartKind: 'scatter' },
  {
    id: 'scatter.cells',
    label: 'Scatter Chart With Cells',
    chartKind: 'scatter',
    hint: 'Each point uses a different color from the palette (Recharts cells).',
  },

  // —— PieChart —
  { id: '', label: 'Simple Pie Chart', chartKind: 'pie' },
  { id: 'pie.donut', label: 'Donut chart', chartKind: 'pie' },
  { id: 'pie.straightAngle', label: 'Straight Angle Pie Chart', chartKind: 'pie' },
  { id: 'pie.customLabel', label: 'Pie Chart With Customized Label', chartKind: 'pie' },
  { id: 'pie.rounded', label: 'Pie Chart with gap and rounded corners', chartKind: 'pie' },
];

/** @deprecated Prefer `SMART_CHART_GALLERY_OPTIONS`. */
export const SMART_CHART_PRESET_OPTIONS = SMART_CHART_GALLERY_OPTIONS;

export function presetsForChartKind(kind: SmartChartType): SmartChartGalleryOption[] {
  return SMART_CHART_GALLERY_OPTIONS.filter((o) => o.chartKind === kind);
}

export type ChartVariantConfig = {
  /** Machine slug: bar, line, composed, … — use for save + `/render-chart`. */
  chartKind: SmartChartType;
  /** Human label from server, e.g. "Composed (area + line)", "Pie". */
  type: string;
  title: string;
  xKey: string;
  yKey: string;
  query: string;
  dataSource: { query: string; refresh: boolean };
};

/** Theme payload echoed by `/generate-chart` and accepted by `/render-chart`. */
export type LlmChartTheme = {
  pageBackground?: string;
  cardBackground?: string;
  cardBorder?: string;
  headingColor?: string;
  mutedColor?: string;
  gridStroke?: string;
  axisStroke?: string;
  seriesColors?: string[];
  tooltipBackground?: string;
  tooltipColor?: string;
  tooltipBorder?: string;
};

/** One drill level the chat assistant requests. */
export type SmartChartDrillLevelRequest = {
  /** New X axis (drill-down dimension) — plain words; matched server-side. */
  xHint: string;
  /** Optional drill Y measure; defaults to parent Y. */
  yHint?: string;
  chartType?: SmartChartType;
  chartPreset?: string;
};

/** Drill-down chain accepted by `/generate-chart`; server returns one child SQL per level. */
export type SmartChartDrillDownRequest = {
  levels: SmartChartDrillLevelRequest[];
};

/** Body for POST `/generate-chart` (partial — server may accept more fields). */
export type GenerateChartRequestBody = {
  prompt: string;
  chartType?: SmartChartType;
  chartPreset?: string;
  chartRenderSpec?: Record<string, unknown>;
  /** Sent together: plain-language hints matched to real SELECT columns after the query runs. */
  xKey?: string;
  yKey?: string;
  /** Extra measure hints for stacked / dual-axis variants (fuzzy-matched to columns). */
  seriesKeys?: string[];
  /** When set, response includes a `drillDown` block (child SQL with `{{PARENT_VALUE}}` placeholder). */
  drillDown?: SmartChartDrillDownRequest;
};

/** One drill level echoed by the server. Each level's SQL filters by EVERY ancestor X column. */
export type SmartChartDrillDownLevel = {
  sqlTemplate: string;
  /** Names of ancestor X columns that appear as `{{PARENT_<name>}}` placeholders in `sqlTemplate`. */
  placeholderNames: string[];
  xKey: string;
  yKey: string;
  chartType: SmartChartType;
  chartPreset?: string;
  title: string;
  parentColumns: string[];
};

/** Drill-down chain echoed by the server. Each level replaces the parent in-place. */
export type SmartChartDrillDown = {
  levels: SmartChartDrillDownLevel[];
};

export type GenerateChartResponse = {
  engine?: 'introspect' | 'curated';
  config: ChartVariantConfig;
  previewData: Record<string, unknown>[];
  chartVariants?: ChartVariantConfig[];
  /** LLM-produced HTML document (iframe); preferred when set. */
  chartHtml?: string;
  chartTheme?: LlmChartTheme;
  documentCss?: string;
  /** Echo from server when `chartPreset` / `chartRenderSpec` were sent. */
  chartPreset?: string;
  chartRenderSpec?: Record<string, unknown>;
  jsx_component?: string;
  /** Present when the request included `drillDown`. */
  drillDown?: SmartChartDrillDown;
};

export type RenderChartResponse = {
  chartHtml: string;
  previewData: Record<string, unknown>[];
};

/** POST `/render-chart` — re-run saved SQL and build HTML (no LLM). */
export type RenderChartRequestBody = {
  sql: string;
  chartType: SmartChartType;
  title: string;
  xKey: string;
  yKey: string;
  chartTheme?: LlmChartTheme;
  documentCss?: string;
  chartPreset?: string;
  chartRenderSpec?: Record<string, unknown>;
  /** Legacy single-placeholder substitution (`{{PARENT_VALUE}}`). */
  parentValue?: string;
  /** Multi-level substitution: `{ columnName: value }` → replaces `{{PARENT_<columnName>}}` in `sql`. */
  parentValues?: Record<string, string>;
  /** Emit `sf-chart-drilldown` postMessage on shape click; chained drill levels. */
  drillEnabled?: boolean;
};

export async function renderChartLive(body: RenderChartRequestBody): Promise<RenderChartResponse> {
  const { data } = await smartChartsClient.post<RenderChartResponse>('/render-chart', body);
  return data;
}

/** POST `/render-table` — re-runs a saved SELECT and returns its rows (no LLM, no chart HTML). */
export type RenderTableRequestBody = {
  sql: string;
  /** Cap returned rows; server defaults to 500, max 2000. */
  rowLimit?: number;
};

export type RenderTableResponse = {
  previewData: Record<string, unknown>[];
  /** Total rows the SQL produced (may be > previewData.length when the server truncated). */
  rowCount: number;
};

export async function renderTableLive(body: RenderTableRequestBody): Promise<RenderTableResponse> {
  const { data } = await smartChartsClient.post<RenderTableResponse>('/render-table', body);
  return data;
}

const SMART_CHART_KINDS = new Set<string>(SMART_CHART_TYPE_OPTIONS.map((o) => o.value));

/** Fallback `bar` if DB has an unexpected slug. */
export function coerceSmartChartType(raw: string): SmartChartType {
  const s = raw.trim();
  if (SMART_CHART_KINDS.has(s)) return s as SmartChartType;
  return 'bar';
}
