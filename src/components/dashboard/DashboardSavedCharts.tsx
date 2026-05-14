import type { CSSProperties, ReactNode } from 'react';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  LayoutGrid,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import {
  coerceSmartChartType,
  renderChartLive,
  type LlmChartTheme,
  type SmartChartDrillDown,
} from '@/api/smartChartsClient';
import Modal from '@/components/Modal';
import {
  dashboardChartRowLayoutService,
  dashboardSavedSmartChartsService,
} from '@/services/api';
import type { DashboardSavedSmartChart } from '@/types/types';
import './dashboard-saved-charts.css';
import {
  defaultChartRowLayout,
  evenChartRows,
  layoutSum,
  maxChartsForLineFromFullCounts,
  normalizeChartRowLayout,
  parseChartRowLayoutFromApi,
  rebalanceLineCountsAfterPick,
  sameNumberArray,
} from '@/components/dashboard/dashboard-row-layout-utils';

/** Parse stored drill JSON; returns undefined unless it has the expected `levels[]` shape. */
function safeParseDrillDown(json: string | undefined): SmartChartDrillDown | undefined {
  if (!json?.trim()) return undefined;
  try {
    const v = JSON.parse(json) as SmartChartDrillDown;
    if (v && Array.isArray(v.levels) && v.levels.length > 0) return v;
  } catch {
    /* ignore */
  }
  return undefined;
}

function safeParseChartRenderSpec(json: string | undefined): Record<string, unknown> | undefined {
  if (!json?.trim()) return undefined;
  try {
    const v = JSON.parse(json) as unknown;
    if (v && typeof v === 'object' && !Array.isArray(v)) return v as Record<string, unknown>;
  } catch {
    /* ignore */
  }
  return undefined;
}

/** Stable key when `srcDoc` updates so the iframe reliably reloads (avoids blank frames in some browsers). */
function htmlFingerprint(html: string): string {
  let h = 5381;
  for (let i = 0; i < html.length; i++) {
    h = ((h << 5) + h) ^ html.charCodeAt(i);
  }
  return (h >>> 0).toString(36);
}

function safeParseChartTheme(json: string | undefined): LlmChartTheme | undefined {
  if (!json?.trim()) return undefined;
  try {
    return JSON.parse(json) as LlmChartTheme;
  } catch {
    return undefined;
  }
}

function renderChartErrorMessage(e: unknown): string {
  const ax = e as {
    response?: { data?: { error?: string | Record<string, unknown> } };
    message?: string;
  };
  const er = ax.response?.data?.error;
  if (typeof er === 'string') return er;
  if (er && typeof er === 'object') {
    const flat = (er as { formErrors?: string[] }).formErrors;
    if (Array.isArray(flat) && flat.length) return flat.join('; ');
    return 'Invalid request (check chart keys vs SQL columns).';
  }
  return ax.message ?? 'Could not refresh chart.';
}

/** Smart charts HTML is static SSR + small inline script; pair allow-scripts with allow-same-origin per HTML guidance. */
const CHART_IFRAME_SANDBOX = 'allow-scripts allow-same-origin';

/** Match iframe height to Smart Charts `.sf-chart-fit` (scaled chart); avoids fixed 16:10 aspect-ratio gaps. */
function SavedChartIframe({
  title,
  html,
  iframeRef: externalRef,
}: {
  title: string;
  html: string;
  iframeRef?: React.MutableRefObject<HTMLIFrameElement | null>;
}) {
  const localRef = useRef<HTMLIFrameElement>(null);
  const iframeRef = externalRef ?? localRef;
  const [contentHeightPx, setContentHeightPx] = useState<number | null>(null);

  const measure = useCallback(() => {
    const frame = iframeRef.current;
    const doc = frame?.contentDocument;
    if (!doc) return;
    const fit = doc.querySelector('.sf-chart-fit') as HTMLElement | null;
    const raw =
      fit?.offsetHeight ??
      doc.documentElement?.scrollHeight ??
      doc.body?.scrollHeight ??
      0;
    if (raw > 8) {
      const cap = Math.min(Math.round(window.innerHeight * 0.72), 720);
      setContentHeightPx(Math.min(Math.ceil(raw), cap));
    }
  }, [iframeRef]);

  const onLoad = useCallback(() => {
    setContentHeightPx(null);
    measure();
    requestAnimationFrame(() => {
      measure();
      requestAnimationFrame(measure);
    });
    window.setTimeout(measure, 120);
    window.setTimeout(measure, 400);
  }, [measure]);

  useLayoutEffect(() => {
    const frame = iframeRef.current;
    const shell = frame?.parentElement;
    if (!frame || !shell) return;
    const ro = new ResizeObserver(() => measure());
    ro.observe(shell);
    window.addEventListener('resize', measure);
    return () => {
      ro.disconnect();
      window.removeEventListener('resize', measure);
    };
  }, [html, measure, iframeRef]);

  return (
    <iframe
      ref={iframeRef}
      className="db-saved-chart-frame"
      title={title}
      srcDoc={html}
      sandbox={CHART_IFRAME_SANDBOX}
      onLoad={onLoad}
      style={contentHeightPx != null ? { height: `${contentHeightPx}px` } : undefined}
    />
  );
}

/** One drilled level for a saved chart card — same shape the chat assistant uses. */
type SavedDrillStep = {
  id: string;
  title: string;
  html: string;
  level: SmartChartDrillDown['levels'][number];
  parentValue: string;
  /**
   * Ordered chain of clicked X values from the saved-chart parent down to this level's PARENT.
   * Mapped positionally against the next level's `parentColumns` when drilling further.
   */
  ancestorValues: string[];
};

/**
 * Body of one saved chart card: renders the parent HTML, listens for drill clicks coming from THIS
 * card's iframe (matched via `event.source`), and walks the saved drill chain in place with a back button.
 */
function SavedChartBody({
  chart,
  parentHtml,
}: {
  chart: DashboardSavedSmartChart;
  parentHtml: string;
}) {
  const drillDown = useMemo(() => safeParseDrillDown(chart.drillDownJson), [chart.drillDownJson]);
  const theme = useMemo(() => safeParseChartTheme(chart.chartThemeJson), [chart.chartThemeJson]);
  const [stack, setStack] = useState<SavedDrillStep[]>([]);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const iframeRef = useRef<HTMLIFrameElement | null>(null);

  useEffect(() => {
    setStack([]);
    setError(null);
  }, [chart.id, parentHtml]);

  const drillIntoNextLevel = useCallback(
    async (xValue: string) => {
      if (!drillDown) return;
      const currentDepth = stack.length;
      if (currentDepth >= drillDown.levels.length) return;
      const nextLevel = drillDown.levels[currentDepth]!;
      const priorAncestors = stack[currentDepth - 1]?.ancestorValues ?? [];
      const ancestorValues = [...priorAncestors, xValue];
      const parentValuesMap: Record<string, string> = {};
      const cols = nextLevel.parentColumns ?? [];
      const minLen = Math.min(cols.length, ancestorValues.length);
      for (let i = 0; i < minLen; i++) parentValuesMap[cols[i]!] = ancestorValues[i]!;
      const isLast = currentDepth === drillDown.levels.length - 1;
      setBusy(true);
      setError(null);
      try {
        const out = await renderChartLive({
          sql: nextLevel.sqlTemplate,
          chartType: nextLevel.chartType,
          title: `${nextLevel.title}: ${xValue}`,
          xKey: nextLevel.xKey,
          yKey: nextLevel.yKey,
          ...(nextLevel.chartPreset ? { chartPreset: nextLevel.chartPreset } : {}),
          ...(theme ? { chartTheme: theme } : {}),
          ...(chart.documentCss?.trim() ? { documentCss: chart.documentCss } : {}),
          parentValues: parentValuesMap,
          drillEnabled: !isLast,
        });
        if (!out.chartHtml?.trim()) {
          setError('Drill chart returned no HTML.');
          return;
        }
        setStack((prev) => [
          ...prev,
          {
            id: `${chart.id}-drill-${prev.length + 1}-${Date.now().toString(36)}`,
            title: `${nextLevel.title}: ${xValue}`,
            html: out.chartHtml,
            level: nextLevel,
            parentValue: xValue,
            ancestorValues,
          },
        ]);
      } catch (e) {
        setError(renderChartErrorMessage(e));
      } finally {
        setBusy(false);
      }
    },
    [chart.id, chart.documentCss, drillDown, stack, theme],
  );

  useEffect(() => {
    if (!drillDown) return;
    const onMessage = (event: MessageEvent) => {
      const frame = iframeRef.current;
      if (!frame || event.source !== frame.contentWindow) return;
      const data = event.data as { type?: string; xValue?: unknown } | null;
      if (!data || data.type !== 'sf-chart-drilldown') return;
      const xValue = typeof data.xValue === 'string' ? data.xValue : '';
      if (!xValue) return;
      if (stack.length >= drillDown.levels.length) return;
      void drillIntoNextLevel(xValue);
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, [drillDown, drillIntoNextLevel, stack]);

  const popLevel = useCallback(() => {
    setStack((prev) => prev.slice(0, -1));
    setError(null);
  }, []);

  const current = stack.length > 0 ? stack[stack.length - 1]! : null;
  const displayHtml = current ? current.html : parentHtml;
  const displayTitle = current ? current.title : chart.title;
  const fingerprint = useMemo(() => htmlFingerprint(displayHtml), [displayHtml]);

  return (
    <>
      {drillDown && stack.length > 0 ? (
        <div className="db-saved-chart-drill-bar">
          <button
            type="button"
            className="db-saved-chart-drill-back"
            aria-label="Back to previous chart"
            onClick={popLevel}
            disabled={busy}
          >
            <span aria-hidden="true">←</span> Back
          </button>
          <span className="db-saved-chart-drill-crumbs">
            <span className="db-saved-chart-drill-crumb">{chart.title}</span>
            {stack.map((step) => (
              <span key={`crumb-${step.id}`} className="db-saved-chart-drill-crumb">
                <span aria-hidden="true">›</span> {step.parentValue}
              </span>
            ))}
          </span>
        </div>
      ) : null}
      <div className="db-saved-chart-iframe-shell">
        <SavedChartIframe
          key={`${chart.id}-${current ? current.id : 'parent'}-${fingerprint}`}
          title={displayTitle}
          html={displayHtml}
          iframeRef={iframeRef}
        />
      </div>
      {busy ? <div className="db-saved-chart-hint">Loading drill chart…</div> : null}
      {error ? <div className="db-saved-chart-error">{error}</div> : null}
    </>
  );
}

interface DashboardSavedChartsProps {
  /**
   * Optional content to render when there are no saved charts. Defaults to nothing,
   * so callers that just want the section to disappear (e.g. the legacy embed) keep
   * the previous behaviour. The dedicated Custom Dashboard page passes a friendly
   * empty-state pointing the user at the chat assistant.
   */
  emptyState?: ReactNode;
  /**
   * Optional content rendered on the left of the section toolbar (Rearrange / Refresh
   * live data row). The Custom Dashboard uses this to drop its Charts/Tables tab
   * switcher on the same row as the section actions instead of stacking it above.
   */
  headerLeading?: ReactNode;
}

export default function DashboardSavedCharts({
  emptyState,
  headerLeading,
}: DashboardSavedChartsProps = {}) {
  const [charts, setCharts] = useState<DashboardSavedSmartChart[]>([]);
  /*
   * Per-card live-render caches keyed by chart id. The id type is `string`
   * (UUID v4) — see `DashboardSavedSmartChart.id` and the `dashboard_saved_smart_chart`
   * Postgres column. Using `Record<string, …>` here matches both the runtime
   * shape and the value used everywhere else in this component.
   */
  const [htmlById, setHtmlById] = useState<Record<string, string>>({});
  const [errorById, setErrorById] = useState<Record<string, string>>({});
  /** Per-card live-refresh spinner. True from kick-off until the live HTML is in `htmlById` (or fails). */
  const [loadingById, setLoadingById] = useState<Record<string, boolean>>({});
  /** True when the displayed HTML for that card is the cached snapshot (live render failed). */
  const [staleById, setStaleById] = useState<Record<string, boolean>>({});
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  /**
   * Reorder mode is opt-in: while it is on we render `reorderDraft` instead of `charts`,
   * disable iframe interactions via an overlay, and hide non-essential header actions so
   * the user can focus on rearranging. Saving commits the order via PATCH-equivalent bulk
   * `/reorder`; cancelling discards the draft and falls back to the persisted order.
   */
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderDraft, setReorderDraft] = useState<DashboardSavedSmartChart[]>([]);
  const [reorderSaving, setReorderSaving] = useState(false);
  const [reorderError, setReorderError] = useState<string | null>(null);
  /** Index of the card currently being dragged (in `reorderDraft`); null when idle. */
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  /** Index the dragged card would land on if dropped now — drives the drop indicator line. */
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  /** Row sizes (charts per line), persisted on the server; always applied (no separate “auto” mode). */
  const [chartRowLayout, setChartRowLayout] = useState<number[] | null>(null);

  const persistChartRowLayout = useCallback(async (layout: number[] | null) => {
    try {
      await dashboardChartRowLayoutService.put({ chartRowLayout: layout });
    } catch {
      /* non-blocking; user still sees local state */
    }
  }, []);

  const [lineLayoutOpen, setLineLayoutOpen] = useState(false);
  const [lineLayoutNumLines, setLineLayoutNumLines] = useState(1);
  /** One entry per line; sums to chart count while the modal is open. */
  const [lineLayoutCounts, setLineLayoutCounts] = useState<number[]>([]);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const [rows, layoutDto] = await Promise.all([
        dashboardSavedSmartChartsService.getAll(),
        dashboardChartRowLayoutService.get().catch(() => ({
          chartRowLayout: null as number[] | null,
          tableRowLayout: null as number[] | null,
        })),
      ]);
      setCharts(rows);
      setChartRowLayout(parseChartRowLayoutFromApi(layoutDto.chartRowLayout));
    } catch (e: unknown) {
      const ax = e as { response?: { data?: { message?: string } }; message?: string };
      setListError(ax.response?.data?.message ?? ax.message ?? 'Could not load saved charts.');
      setCharts([]);
      setChartRowLayout(null);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const onSaved = () => {
      // While the user is mid-rearrange we skip the auto-reload so their draft order
      // (which doesn't yet know about the new chart) isn't silently committed without it.
      if (reorderMode) return;
      void loadList();
    };
    window.addEventListener('dyeing-saved-charts-changed', onSaved);
    return () => window.removeEventListener('dyeing-saved-charts-changed', onSaved);
  }, [loadList, reorderMode]);

  useEffect(() => {
    if (renamingId == null) return;
    const el = renameInputRef.current;
    el?.focus();
    el?.select();
  }, [renamingId]);

  /**
   * Re-run each saved chart's stored SQL via `/render-chart` so the dashboard always shows LIVE data.
   * This endpoint runs the saved SELECT and rebuilds HTML — NO LLM involvement, NO re-planning.
   * The cached `chartHtmlSnapshot` is used only as an instant placeholder while the live render is in
   * flight, and as a graceful fallback if the live re-render fails (with a small "cached" marker).
   * Drill-down clicks continue to use saved `drillDownJson` SQL templates via the same endpoint.
   */
  const refreshChartLive = useCallback(
    async (chart: DashboardSavedSmartChart, signal?: { cancelled: boolean }) => {
      const id = chart.id;
      if (id == null) return;
      const sql = chart.sqlQuery?.trim();
      if (!sql) {
        if (signal?.cancelled) return;
        setLoadingById((prev) => ({ ...prev, [id]: false }));
        if (!chart.chartHtmlSnapshot?.trim()) {
          setErrorById((prev) => ({
            ...prev,
            [id]: 'No SQL stored for this chart — re-create it from the chat assistant.',
          }));
        }
        return;
      }
      try {
        const theme = safeParseChartTheme(chart.chartThemeJson);
        const renderSpec = safeParseChartRenderSpec(chart.chartRenderSpecJson);
        const drillDown = safeParseDrillDown(chart.drillDownJson);
        const out = await renderChartLive({
          sql,
          chartType: coerceSmartChartType(chart.chartType),
          title: chart.title,
          xKey: chart.xKey,
          yKey: chart.yKey,
          ...(chart.chartPreset ? { chartPreset: chart.chartPreset } : {}),
          ...(theme ? { chartTheme: theme } : {}),
          ...(chart.documentCss?.trim() ? { documentCss: chart.documentCss } : {}),
          ...(renderSpec ? { chartRenderSpec: renderSpec } : {}),
          drillEnabled: !!drillDown,
        });
        if (signal?.cancelled) return;
        if (out.chartHtml?.trim()) {
          setHtmlById((prev) => ({ ...prev, [id]: out.chartHtml }));
          setErrorById((prev) => {
            if (!(id in prev)) return prev;
            const { [id]: _drop, ...rest } = prev;
            return rest;
          });
          setStaleById((prev) => {
            if (!prev[id]) return prev;
            const { [id]: _drop, ...rest } = prev;
            return rest;
          });
        } else if (!chart.chartHtmlSnapshot?.trim()) {
          setErrorById((prev) => ({ ...prev, [id]: 'Live render returned no HTML.' }));
        }
      } catch (e) {
        if (signal?.cancelled) return;
        const msg = renderChartErrorMessage(e);
        if (chart.chartHtmlSnapshot?.trim()) {
          // Keep cached snapshot visible; flag it as stale so the user knows.
          setStaleById((prev) => ({ ...prev, [id]: true }));
        } else {
          setErrorById((prev) => ({ ...prev, [id]: msg }));
        }
      } finally {
        if (!signal?.cancelled) {
          setLoadingById((prev) => ({ ...prev, [id]: false }));
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (charts.length === 0) {
      setHtmlById({});
      setErrorById({});
      setLoadingById({});
      setStaleById({});
      return;
    }

    // Seed each card with its cached snapshot (so the chart is visible immediately) and mark loading.
    const initialHtml: Record<string, string> = {};
    const initialLoading: Record<string, boolean> = {};
    const initialErr: Record<string, string> = {};
    for (const c of charts) {
      const id = c.id;
      if (id == null) continue;
      if (c.chartHtmlSnapshot?.trim()) initialHtml[id] = c.chartHtmlSnapshot;
      initialLoading[id] = true;
    }
    setHtmlById(initialHtml);
    setErrorById(initialErr);
    setLoadingById(initialLoading);
    setStaleById({});

    const signal = { cancelled: false };
    void Promise.all(charts.map((c) => refreshChartLive(c, signal)));
    return () => {
      signal.cancelled = true;
    };
  }, [charts, refreshChartLive]);

  /** Re-run the live SQL for every visible saved chart in parallel. Drives the section-level button. */
  const handleRefreshAll = useCallback(() => {
    if (charts.length === 0) return;
    const seedLoading: Record<string, boolean> = {};
    for (const c of charts) {
      if (c.id != null) seedLoading[c.id] = true;
    }
    setLoadingById((prev) => ({ ...prev, ...seedLoading }));
    void Promise.all(charts.map((c) => refreshChartLive(c)));
  }, [charts, refreshChartLive]);

  const anyChartLoading = useMemo(
    () => charts.some((c) => c.id != null && loadingById[c.id]),
    [charts, loadingById],
  );

  const visibleCharts = reorderMode ? reorderDraft : charts;

  useEffect(() => {
    const n = charts.length;
    if (n === 0) {
      setChartRowLayout((prev) => {
        if (prev == null || prev.length === 0) return prev;
        void persistChartRowLayout(null);
        return null;
      });
      return;
    }
    setChartRowLayout((prev) => {
      const normalized = normalizeChartRowLayout(n, prev);
      const next = normalized ?? defaultChartRowLayout(n);
      if (sameNumberArray(prev, next)) return prev;
      void persistChartRowLayout(next);
      return next;
    });
  }, [charts.length, persistChartRowLayout]);

  const layoutForDisplay = useMemo(() => {
    const n = visibleCharts.length;
    if (n === 0) return null;
    if (chartRowLayout?.length) {
      const sum = layoutSum(chartRowLayout);
      if (sum === n) return chartRowLayout.map((x) => Math.max(1, Math.round(Number(x))));
      const coerced = normalizeChartRowLayout(n, chartRowLayout);
      if (coerced && layoutSum(coerced) === n) {
        return coerced.map((x) => Math.max(1, Math.round(Number(x))));
      }
    }
    return defaultChartRowLayout(n);
  }, [chartRowLayout, visibleCharts.length]);

  const chartRowChunks = useMemo(() => {
    if (!layoutForDisplay?.length) return [];
    let offset = 0;
    const chunks: DashboardSavedSmartChart[][] = [];
    for (const rawSize of layoutForDisplay) {
      if (offset >= visibleCharts.length) break;
      const size = Math.max(0, Math.round(Number(rawSize)));
      const take = Math.min(size, visibleCharts.length - offset);
      if (take > 0) {
        chunks.push(visibleCharts.slice(offset, offset + take));
        offset += take;
      }
    }
    if (offset < visibleCharts.length) {
      chunks.push(visibleCharts.slice(offset));
    }
    return chunks;
  }, [layoutForDisplay, visibleCharts]);

  const openLineLayoutModal = useCallback(() => {
    const n = charts.length;
    if (n === 0) return;
    const L = chartRowLayout;
    if (L && L.length > 0 && layoutSum(L) === n) {
      setLineLayoutNumLines(L.length);
      setLineLayoutCounts(L.map((x) => Math.max(1, Math.round(Number(x)))));
    } else {
      const d = defaultChartRowLayout(n);
      setLineLayoutNumLines(d.length);
      setLineLayoutCounts(d.slice());
    }
    setLineLayoutOpen(true);
  }, [charts.length, chartRowLayout]);

  const closeLineLayoutModal = useCallback(() => {
    setLineLayoutOpen(false);
  }, []);

  const applyLineLayoutNumLines = useCallback((nextLines: number, chartCount: number) => {
    const capped = Math.max(1, Math.min(nextLines, chartCount));
    setLineLayoutNumLines(capped);
    setLineLayoutCounts(evenChartRows(chartCount, capped));
  }, []);

  const handleLineLayoutCountChange = useCallback(
    (lineIndex: number, newVal: number) => {
      const n = charts.length;
      if (n <= 0 || lineLayoutNumLines <= 1) return;
      setLineLayoutCounts((prev) =>
        rebalanceLineCountsAfterPick(n, lineLayoutNumLines, prev, lineIndex, newVal),
      );
    },
    [charts.length, lineLayoutNumLines],
  );

  const saveLineLayoutModal = useCallback(() => {
    const n = charts.length;
    if (n === 0) {
      setLineLayoutOpen(false);
      return;
    }
    if (lineLayoutNumLines <= 1) {
      setChartRowLayout([n]);
      void persistChartRowLayout([n]);
      setLineLayoutOpen(false);
      return;
    }
    const full = lineLayoutCounts
      .slice(0, lineLayoutNumLines)
      .map((x) => Math.max(1, Math.round(Number(x))));
    while (full.length < lineLayoutNumLines) full.push(1);
    const resolved =
      layoutSum(full) === n ? full : evenChartRows(n, lineLayoutNumLines);
    setChartRowLayout(resolved);
    void persistChartRowLayout(resolved);
    setLineLayoutOpen(false);
  }, [charts.length, lineLayoutNumLines, lineLayoutCounts, persistChartRowLayout]);

  const openDeleteModal = (id: string, title: string) => {
    setDeleteTarget({ id, title });
  };

  const closeDeleteModal = () => {
    if (deleteBusy) return;
    setDeleteTarget(null);
  };

  const confirmDeleteChart = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await dashboardSavedSmartChartsService.delete(deleteTarget.id);
      if (renamingId === deleteTarget.id) {
        setRenamingId(null);
        setRenameDraft('');
      }
      setDeleteTarget(null);
      await loadList();
    } catch {
      /* ignore */
    } finally {
      setDeleteBusy(false);
    }
  };

  const beginRename = (id: string, title: string) => {
    setRenamingId(id);
    setRenameDraft(title);
  };

  const cancelRename = () => {
    setRenamingId(null);
    setRenameDraft('');
  };

  const commitRename = async (id: string) => {
    const next = renameDraft.trim();
    if (!next || renameSaving) return;
    setRenameSaving(true);
    try {
      await dashboardSavedSmartChartsService.patch(id, { title: next });
      setCharts((prev) => prev.map((row) => (row.id === id ? { ...row, title: next } : row)));
      cancelRename();
    } catch {
      /* ignore; could surface toast */
    } finally {
      setRenameSaving(false);
    }
  };

  const enterReorderMode = useCallback(() => {
    if (charts.length < 2) return;
    setLineLayoutOpen(false);
    setRenamingId(null);
    setRenameDraft('');
    setDeleteTarget(null);
    setReorderDraft(charts.slice());
    setReorderMode(true);
    setReorderError(null);
    setDragIndex(null);
    setDragOverIndex(null);
  }, [charts]);

  const exitReorderMode = useCallback(() => {
    setReorderMode(false);
    setReorderDraft([]);
    setDragIndex(null);
    setDragOverIndex(null);
    setReorderError(null);
  }, []);

  /** Move a card from one position to another inside the draft (immutable splice). */
  const moveDraftItem = useCallback((from: number, to: number) => {
    setReorderDraft((prev) => {
      if (
        from === to ||
        from < 0 ||
        to < 0 ||
        from >= prev.length ||
        to >= prev.length
      ) {
        return prev;
      }
      const next = prev.slice();
      const [moved] = next.splice(from, 1);
      if (!moved) return prev;
      next.splice(to, 0, moved);
      return next;
    });
  }, []);

  const handleDragStart = useCallback(
    (idx: number) => (e: React.DragEvent<HTMLElement>) => {
      setDragIndex(idx);
      setDragOverIndex(idx);
      e.dataTransfer.effectAllowed = 'move';
      // Some browsers require a payload to permit the drag operation.
      try {
        e.dataTransfer.setData('text/plain', String(idx));
      } catch {
        /* ignore — Safari quirks */
      }
    },
    [],
  );

  const handleDragOver = useCallback(
    (idx: number) => (e: React.DragEvent<HTMLElement>) => {
      if (dragIndex == null) return;
      e.preventDefault();
      e.dataTransfer.dropEffect = 'move';
      if (dragOverIndex !== idx) setDragOverIndex(idx);
    },
    [dragIndex, dragOverIndex],
  );

  const handleDrop = useCallback(
    (idx: number) => (e: React.DragEvent<HTMLElement>) => {
      e.preventDefault();
      const from = dragIndex;
      setDragIndex(null);
      setDragOverIndex(null);
      if (from == null || from === idx) return;
      moveDraftItem(from, idx);
    },
    [dragIndex, moveDraftItem],
  );

  const handleDragEnd = useCallback(() => {
    setDragIndex(null);
    setDragOverIndex(null);
  }, []);

  const saveReorder = useCallback(async () => {
    if (reorderSaving) return;
    const orderedIds = reorderDraft
      .map((c) => c.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (orderedIds.length === 0) {
      exitReorderMode();
      return;
    }
    setReorderSaving(true);
    setReorderError(null);
    try {
      await dashboardSavedSmartChartsService.reorder(orderedIds);
      // Reflect the persisted sequence locally without a full reload — saved HTML, drill state,
      // and live-refresh caches per card stay intact, just in the new order.
      setCharts(reorderDraft.map((c, i) => ({ ...c, displayOrder: i })));
      exitReorderMode();
    } catch (e: unknown) {
      const ax = e as {
        response?: {
          data?: { error?: { message?: string } | string; message?: string };
        };
        message?: string;
      };
      const d = ax.response?.data;
      const msg =
        (typeof d?.error === 'object' && d?.error?.message) ||
        (typeof d?.error === 'string' ? d.error : undefined) ||
        d?.message ||
        ax.message ||
        'Could not save the new order.';
      setReorderError(msg);
    } finally {
      setReorderSaving(false);
    }
  }, [reorderDraft, reorderSaving, exitReorderMode]);

  if (listLoading) return null;

  if (listError) {
    return (
      <section className="db-saved-charts-section" aria-label="Saved charts">
        {headerLeading ? (
          <div className="db-saved-charts-toolbar">
            <div className="db-saved-charts-toolbar-leading">{headerLeading}</div>
          </div>
        ) : null}
        <div className="db-saved-charts-board">
          <div className="db-saved-chart-error">{listError}</div>
        </div>
      </section>
    );
  }

  if (charts.length === 0) {
    if (emptyState) {
      return (
        <section className="db-saved-charts-section" aria-label="Saved smart charts">
          {headerLeading ? (
            <div className="db-saved-charts-toolbar">
              <div className="db-saved-charts-toolbar-leading">{headerLeading}</div>
            </div>
          ) : null}
          <div className="db-saved-charts-board db-saved-charts-board--empty">{emptyState}</div>
        </section>
      );
    }
    return null;
  }

  const canEnterReorder = charts.length >= 2 && !anyChartLoading;
  const sectionClassName = `db-saved-charts-section${
    reorderMode ? ' db-saved-charts-section--reorder' : ''
  }`;

  const lineLayoutChartCount = charts.length;
  const countsUi = (() => {
    const s = lineLayoutCounts.slice(0, lineLayoutNumLines);
    while (s.length < lineLayoutNumLines) s.push(1);
    return s;
  })();

  const lineLayoutInvalid =
    lineLayoutChartCount > 0 &&
    lineLayoutNumLines > 1 &&
    (countsUi.length !== lineLayoutNumLines ||
      layoutSum(countsUi) !== lineLayoutChartCount ||
      countsUi.some((c) => c < 1));

  function renderSavedChartCard(c: DashboardSavedSmartChart, idx: number): ReactNode {
    const id = c.id;
    if (id == null) return null;
    const html = htmlById[id];
    const err = errorById[id];
    const isLoading = !!loadingById[id];
    const isStale = !!staleById[id];
    const isDragging = reorderMode && dragIndex === idx;
    const isDropTarget =
      reorderMode && dragIndex != null && dragOverIndex === idx && dragIndex !== idx;
    const dropAbove = isDropTarget && (dragIndex as number) > idx;
    const dropBelow = isDropTarget && (dragIndex as number) < idx;
    const cardClassName = [
      'db-saved-chart-card',
      html ? 'db-saved-chart-card--chart' : 'db-saved-chart-card--pending',
      reorderMode ? 'db-saved-chart-card--reorder' : '',
      isDragging ? 'db-saved-chart-card--dragging' : '',
      dropAbove ? 'db-saved-chart-card--drop-above' : '',
      dropBelow ? 'db-saved-chart-card--drop-below' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <article
        key={id != null && String(id).length > 0 ? id : `saved-chart-${idx}`}
        className={cardClassName}
        draggable={reorderMode}
        onDragStart={reorderMode ? handleDragStart(idx) : undefined}
        onDragOver={reorderMode ? handleDragOver(idx) : undefined}
        onDragEnter={reorderMode ? handleDragOver(idx) : undefined}
        onDrop={reorderMode ? handleDrop(idx) : undefined}
        onDragEnd={reorderMode ? handleDragEnd : undefined}
      >
        <header className="db-saved-chart-chart-header">
          {!reorderMode && renamingId === id ? (
            <div className="db-saved-chart-rename-editor">
              <input
                ref={renameInputRef}
                type="text"
                className="db-saved-chart-rename-input"
                value={renameDraft}
                maxLength={512}
                disabled={renameSaving}
                aria-label="Chart name"
                onChange={(e) => setRenameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    void commitRename(id);
                  }
                  if (e.key === 'Escape') {
                    e.preventDefault();
                    cancelRename();
                  }
                }}
              />
              <div className="db-saved-chart-rename-actions">
                <button
                  type="button"
                  className="db-saved-chart-rename-save"
                  disabled={renameSaving || !renameDraft.trim()}
                  onClick={() => void commitRename(id)}
                >
                  {renameSaving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="db-saved-chart-rename-cancel"
                  disabled={renameSaving}
                  onClick={cancelRename}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <h3 className="db-saved-chart-heading">{c.title}</h3>
              {!reorderMode ? (
                <div className="db-saved-chart-header-actions">
                  <button
                    type="button"
                    className="db-saved-chart-rename-btn"
                    aria-label={`Rename chart: ${c.title}`}
                    title="Rename chart"
                    onClick={() => beginRename(id, c.title)}
                  >
                    <Pencil size={15} strokeWidth={1.85} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="db-saved-chart-dismiss"
                    aria-label={`Delete chart: ${c.title}`}
                    title="Delete chart"
                    onClick={() => openDeleteModal(id, c.title)}
                  >
                    <Trash2 size={15} strokeWidth={1.85} aria-hidden />
                  </button>
                </div>
              ) : null}
            </>
          )}
        </header>
        {html ? (
          <>
            {isStale ? (
              <div className="db-saved-chart-stale">
                Showing last cached chart — couldn't refresh live data.
              </div>
            ) : null}
            <SavedChartBody chart={c} parentHtml={html} />
            {isLoading ? <div className="db-saved-chart-hint">Refreshing live data…</div> : null}
          </>
        ) : err ? (
          <div className="db-saved-chart-error">{err}</div>
        ) : isLoading ? (
          <div className="db-saved-chart-hint">Loading live chart…</div>
        ) : (
          <div className="db-saved-chart-hint">No chart data available.</div>
        )}
        {reorderMode ? <div className="db-saved-chart-reorder-overlay" aria-hidden /> : null}
      </article>
    );
  }

  return (
    <section className={sectionClassName} aria-label="Saved smart charts">
      <div className="db-saved-charts-toolbar">
        {headerLeading ? (
          <div className="db-saved-charts-toolbar-leading">{headerLeading}</div>
        ) : null}
        {reorderMode ? (
          <>
            <span className="db-saved-charts-toolbar-hint" role="status">
              Drag a card to a new position, then click <strong>Save order</strong> to apply.
            </span>
            <button
              type="button"
              className="db-saved-charts-toolbar-btn db-saved-charts-toolbar-btn-cancel"
              onClick={exitReorderMode}
              disabled={reorderSaving}
            >
              <X size={14} strokeWidth={2.2} aria-hidden />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              className="db-saved-charts-toolbar-btn db-saved-charts-toolbar-btn-save"
              onClick={() => void saveReorder()}
              disabled={reorderSaving}
            >
              <Check size={14} strokeWidth={2.4} aria-hidden />
              <span>{reorderSaving ? 'Saving…' : 'Save order'}</span>
            </button>
          </>
        ) : (
          <>
            <button
              type="button"
              className="db-saved-charts-toolbar-btn db-saved-charts-toolbar-btn-rearrange"
              onClick={enterReorderMode}
              disabled={!canEnterReorder}
              aria-label="Rearrange the order of saved charts"
              title={
                charts.length < 2
                  ? 'Save at least two charts to enable rearranging'
                  : anyChartLoading
                    ? 'Wait for live data to finish loading…'
                    : 'Rearrange chart order'
              }
            >
              <ArrowUpDown size={14} strokeWidth={2} aria-hidden />
              <span>Rearrange</span>
            </button>
            <button
              type="button"
              className="db-saved-charts-toolbar-btn db-saved-charts-toolbar-btn-line-layout"
              onClick={openLineLayoutModal}
              aria-label="Choose how many charts appear on each line"
              title="Choose how many charts appear on each line"
            >
              <LayoutGrid size={14} strokeWidth={2} aria-hidden />
              <span>Line layout</span>
            </button>
            <button
              type="button"
              className="db-saved-charts-refresh-all"
              onClick={handleRefreshAll}
              disabled={anyChartLoading}
              aria-label="Refresh live data for all saved charts"
              title={anyChartLoading ? 'Refreshing live data…' : 'Refresh live data for all charts'}
            >
              <RefreshCw
                size={14}
                strokeWidth={2}
                aria-hidden
                className={anyChartLoading ? 'db-saved-chart-refresh-spin' : undefined}
              />
              <span>{anyChartLoading ? 'Refreshing…' : 'Refresh live data'}</span>
            </button>
          </>
        )}
      </div>
      <div className="db-saved-charts-board">
        {reorderError ? (
          <div className="db-saved-chart-error db-saved-charts-reorder-error">{reorderError}</div>
        ) : null}
        <div className="db-saved-charts-grid db-saved-charts-grid--custom-rows">
          {chartRowChunks.map((row, ri) => {
            const offset = layoutForDisplay!.slice(0, ri).reduce((a, sz) => a + sz, 0);
            return (
              <div
                key={`chart-row-${ri}`}
                className="db-saved-charts-row"
                style={
                  {
                    ['--db-saved-charts-row-cols' as string]: String(
                      Math.max(1, row.length),
                    ),
                  } as CSSProperties
                }
              >
                {row.map((c, j) => renderSavedChartCard(c, offset + j))}
              </div>
            );
          })}
        </div>
      </div>

      <Modal
        isOpen={deleteTarget !== null}
        onClose={closeDeleteModal}
        title="Delete saved chart?"
        subtitle={
          deleteTarget
            ? `“${deleteTarget.title}” will be deleted from your dashboard.`
            : undefined
        }
        overlayClassName="db-saved-chart-delete-modal-overlay"
        contentClassName="db-saved-chart-delete-modal"
        icon={<Trash2 size={22} color="#b91c1c" aria-hidden />}
        footer={
          <div className="db-saved-chart-delete-modal-footer">
            <button
              type="button"
              className="btn btn-secondary"
              disabled={deleteBusy}
              onClick={closeDeleteModal}
            >
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-danger"
              disabled={deleteBusy}
              onClick={() => void confirmDeleteChart()}
            >
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        }
      >
        <p className="db-saved-chart-delete-modal-body">This action cannot be undone.</p>
      </Modal>

      <Modal
        isOpen={lineLayoutOpen}
        onClose={closeLineLayoutModal}
        title="Chart line layout"
        subtitle="Choose how many lines you use and how many charts sit on each line. Order follows your saved list (use Rearrange to change it)."
        contentClassName="db-saved-chart-line-layout-modal"
        footer={
          <div className="db-saved-chart-line-layout-modal-footer">
            <button type="button" className="btn btn-secondary" onClick={closeLineLayoutModal}>
              Cancel
            </button>
            <button
              type="button"
              className="btn btn-primary"
              disabled={lineLayoutInvalid}
              onClick={saveLineLayoutModal}
            >
              Save layout
            </button>
          </div>
        }
      >
        <div className="db-saved-chart-line-layout-body">
          <p className="db-saved-chart-line-layout-count">
            You have <strong>{lineLayoutChartCount}</strong> saved chart
            {lineLayoutChartCount === 1 ? '' : 's'}.
          </p>

          <div className="db-saved-chart-line-layout-custom">
            <div className="db-saved-chart-line-layout-field">
              <label htmlFor="db-line-layout-num-lines">Number of lines</label>
              <select
                id="db-line-layout-num-lines"
                className="db-saved-chart-line-layout-select"
                value={lineLayoutNumLines}
                onChange={(e) =>
                  applyLineLayoutNumLines(
                    Number.parseInt(e.target.value, 10),
                    lineLayoutChartCount,
                  )
                }
              >
                {Array.from({ length: lineLayoutChartCount }, (_, i) => i + 1).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            {lineLayoutNumLines <= 1 ? (
              <p className="db-saved-chart-line-layout-hint">
                All charts appear on a single full-width line.
              </p>
            ) : (
              <>
                {Array.from({ length: lineLayoutNumLines }, (_, i) => {
                  const maxV = maxChartsForLineFromFullCounts(
                    lineLayoutChartCount,
                    lineLayoutNumLines,
                    countsUi,
                    i,
                  );
                  const v = Math.min(countsUi[i] ?? 1, maxV);
                  return (
                    <div key={`line-count-${i}`} className="db-saved-chart-line-layout-field">
                      <label htmlFor={`db-line-count-${i}`}>Charts on line {i + 1}</label>
                      <select
                        id={`db-line-count-${i}`}
                        className="db-saved-chart-line-layout-select"
                        value={v}
                        onChange={(e) =>
                          handleLineLayoutCountChange(
                            i,
                            Number.parseInt(e.target.value, 10),
                          )
                        }
                      >
                        {Array.from({ length: maxV }, (_, j) => j + 1).map((nch) => (
                          <option key={nch} value={nch}>
                            {nch}
                          </option>
                        ))}
                      </select>
                    </div>
                  );
                })}
              </>
            )}
          </div>

          {lineLayoutInvalid ? (
            <p className="db-saved-chart-line-layout-error" role="alert">
              Each line needs at least one chart and the counts must add up to your total saved charts.
            </p>
          ) : null}
        </div>
      </Modal>
    </section>
  );
}
