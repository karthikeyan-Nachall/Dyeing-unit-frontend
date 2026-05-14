import type { CSSProperties, ReactNode } from 'react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowUpDown,
  Check,
  LayoutGrid,
  Pencil,
  RefreshCw,
  Trash2,
  X,
} from 'lucide-react';
import { renderTableLive } from '@/api/smartChartsClient';
import Modal from '@/components/Modal';
import {
  dashboardChartRowLayoutService,
  dashboardSavedSmartTablesService,
} from '@/services/api';
import type { DashboardSavedSmartTable } from '@/types/types';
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
import './dashboard-saved-tables.css';
import './dashboard-saved-charts.css';

/* ------------------------------------------------------------------ */
/* Helpers (pure data transforms — extracted so React can memoize them) */
/* ------------------------------------------------------------------ */

/** Cap rows shown inline on a card; the rest is paginated. */
const TABLE_CARD_PAGE_SIZE = 10;

function formatCellValue(value: unknown): string {
  if (value == null) return '';
  if (value instanceof Date) return value.toISOString();
  if (typeof value === 'object') {
    try {
      return JSON.stringify(value);
    } catch {
      return String(value);
    }
  }
  return String(value);
}

function describeRenderError(e: unknown): string {
  const ax = e as {
    response?: { data?: { error?: string | Record<string, unknown> } };
    message?: string;
  };
  const er = ax.response?.data?.error;
  if (typeof er === 'string') return er;
  if (er && typeof er === 'object') {
    const flat = (er as { formErrors?: string[] }).formErrors;
    if (Array.isArray(flat) && flat.length) return flat.join('; ');
    return 'Invalid request (check the saved SQL).';
  }
  return ax.message ?? 'Could not refresh table.';
}

/* ------------------------------------------------------------------ */
/* Single-card body                                                    */
/* ------------------------------------------------------------------ */

function SavedTableBody({
  rows,
  isLoading,
}: {
  rows: Record<string, unknown>[];
  isLoading: boolean;
}) {
  const [page, setPage] = useState(0);

  /** Stable column order = union of all keys across rows (in first-seen order). */
  const columns = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (const row of rows) {
      for (const k of Object.keys(row)) {
        if (!seen.has(k)) {
          seen.add(k);
          out.push(k);
        }
      }
    }
    return out;
  }, [rows]);

  const pageCount = Math.max(1, Math.ceil(rows.length / TABLE_CARD_PAGE_SIZE));
  const safePage = Math.min(page, pageCount - 1);
  const visibleRows = useMemo(
    () =>
      rows.slice(
        safePage * TABLE_CARD_PAGE_SIZE,
        safePage * TABLE_CARD_PAGE_SIZE + TABLE_CARD_PAGE_SIZE,
      ),
    [rows, safePage],
  );

  if (rows.length === 0) {
    return (
      <div className="db-saved-table-empty">
        {isLoading ? 'Loading live data…' : 'No rows for this table.'}
      </div>
    );
  }

  return (
    <>
      <div className="db-saved-table-scroll" role="region" aria-label="Saved table data">
        <table className="db-saved-table">
          <thead>
            <tr>
              {columns.map((col) => (
                <th
                  key={col}
                  scope="col"
                  className="db-saved-table-col"
                >
                  {col}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {visibleRows.map((row, idx) => {
              const absoluteIdx = safePage * TABLE_CARD_PAGE_SIZE + idx;
              return (
                <tr key={absoluteIdx}>
                  {columns.map((col) => {
                    const raw = row[col];
                    const text = formatCellValue(raw);
                    const isNull = raw == null || raw === '';
                    return (
                      <td
                        key={col}
                        className={`db-saved-table-cell${isNull ? ' db-saved-table-cell-null' : ''}`}
                      >
                        {isNull ? <span className="db-saved-table-null">—</span> : text}
                      </td>
                    );
                  })}
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {rows.length > TABLE_CARD_PAGE_SIZE ? (
        <div className="db-saved-table-pagination">
          <button
            type="button"
            className="db-saved-table-page-btn"
            onClick={() => setPage((p) => Math.max(0, p - 1))}
            disabled={safePage === 0}
          >
            ← Prev
          </button>
          <span className="db-saved-table-page-info">
            Page {safePage + 1} of {pageCount}
          </span>
          <button
            type="button"
            className="db-saved-table-page-btn"
            onClick={() => setPage((p) => Math.min(pageCount - 1, p + 1))}
            disabled={safePage >= pageCount - 1}
          >
            Next →
          </button>
        </div>
      ) : null}
      {isLoading ? <div className="db-saved-table-hint">Refreshing live data…</div> : null}
    </>
  );
}

/* ------------------------------------------------------------------ */
/* Section grid                                                        */
/* ------------------------------------------------------------------ */

interface DashboardSavedTablesProps {
  /**
   * Rendered when there are no saved tables. Defaults to nothing so the section disappears
   * gracefully on screens that don't need an empty-state.
   */
  emptyState?: ReactNode;
  /**
   * Optional content rendered on the left of the section toolbar (Rearrange / Refresh
   * live data row). The Custom Dashboard uses this to drop its Charts/Tables tab
   * switcher on the same row as the section actions instead of stacking it above.
   */
  headerLeading?: ReactNode;
}

export default function DashboardSavedTables({
  emptyState,
  headerLeading,
}: DashboardSavedTablesProps = {}) {
  const [tables, setTables] = useState<DashboardSavedSmartTable[]>([]);
  /*
   * Per-card live-data caches keyed by table id. The id type is `string`
   * (UUID v4) — see `DashboardSavedSmartTable.id` and the
   * `dashboard_saved_smart_table` Postgres column.
   */
  const [rowsById, setRowsById] = useState<Record<string, Record<string, unknown>[]>>({});
  const [errorById, setErrorById] = useState<Record<string, string>>({});
  const [loadingById, setLoadingById] = useState<Record<string, boolean>>({});
  const [listLoading, setListLoading] = useState(true);
  const [listError, setListError] = useState<string | null>(null);
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [renameSaving, setRenameSaving] = useState(false);
  const renameInputRef = useRef<HTMLInputElement>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; title: string } | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  /**
   * Reorder mode mirrors the saved-charts UX: while on, render `reorderDraft` and disable
   * non-essential actions; saving commits the new order via the bulk `/reorder` endpoint.
   */
  const [reorderMode, setReorderMode] = useState(false);
  const [reorderDraft, setReorderDraft] = useState<DashboardSavedSmartTable[]>([]);
  const [reorderSaving, setReorderSaving] = useState(false);
  const [reorderError, setReorderError] = useState<string | null>(null);
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [dragOverIndex, setDragOverIndex] = useState<number | null>(null);

  /** Row sizes (tables per line), persisted with chart layout on the same API row (`tableRowLayout`). */
  const [tableRowLayout, setTableRowLayout] = useState<number[] | null>(null);

  const persistTableRowLayout = useCallback(async (layout: number[] | null) => {
    try {
      await dashboardChartRowLayoutService.put({ tableRowLayout: layout });
    } catch {
      /* non-blocking */
    }
  }, []);

  const [lineLayoutOpen, setLineLayoutOpen] = useState(false);
  const [lineLayoutNumLines, setLineLayoutNumLines] = useState(1);
  const [lineLayoutCounts, setLineLayoutCounts] = useState<number[]>([]);

  const loadList = useCallback(async () => {
    setListLoading(true);
    setListError(null);
    try {
      const [rows, layoutDto] = await Promise.all([
        dashboardSavedSmartTablesService.getAll(),
        dashboardChartRowLayoutService.get().catch(() => ({
          chartRowLayout: null as number[] | null,
          tableRowLayout: null as number[] | null,
        })),
      ]);
      setTables(rows);
      setTableRowLayout(parseChartRowLayoutFromApi(layoutDto.tableRowLayout));
    } catch (e: unknown) {
      const ax = e as { response?: { data?: { message?: string } }; message?: string };
      setListError(ax.response?.data?.message ?? ax.message ?? 'Could not load saved tables.');
      setTables([]);
      setTableRowLayout(null);
    } finally {
      setListLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadList();
  }, [loadList]);

  useEffect(() => {
    const onSaved = () => {
      if (reorderMode) return;
      void loadList();
    };
    window.addEventListener('dyeing-saved-tables-changed', onSaved);
    return () => window.removeEventListener('dyeing-saved-tables-changed', onSaved);
  }, [loadList, reorderMode]);

  useEffect(() => {
    if (renamingId == null) return;
    const el = renameInputRef.current;
    el?.focus();
    el?.select();
  }, [renamingId]);

  /**
   * Re-run each saved table's stored SELECT via smart_charts `/render-table` so the
   * dashboard always shows LIVE rows. The backend no longer caches a row snapshot,
   * so a failed live fetch surfaces an inline error (with the title still visible)
   * instead of falling back to stale data.
   */
  const refreshTableLive = useCallback(
    async (table: DashboardSavedSmartTable, signal?: { cancelled: boolean }) => {
      const id = table.id;
      if (id == null) return;
      const sql = table.sqlQuery?.trim();
      if (!sql) {
        if (signal?.cancelled) return;
        setLoadingById((prev) => ({ ...prev, [id]: false }));
        setErrorById((prev) => ({
          ...prev,
          [id]: 'No SQL stored for this table — re-create it from the chat assistant.',
        }));
        return;
      }
      try {
        const out = await renderTableLive({ sql });
        if (signal?.cancelled) return;
        setRowsById((prev) => ({ ...prev, [id]: out.previewData }));
        setErrorById((prev) => {
          if (!(id in prev)) return prev;
          const { [id]: _drop, ...rest } = prev;
          return rest;
        });
      } catch (e) {
        if (signal?.cancelled) return;
        setErrorById((prev) => ({ ...prev, [id]: describeRenderError(e) }));
      } finally {
        if (!signal?.cancelled) {
          setLoadingById((prev) => ({ ...prev, [id]: false }));
        }
      }
    },
    [],
  );

  useEffect(() => {
    if (tables.length === 0) {
      setRowsById({});
      setErrorById({});
      setLoadingById({});
      return;
    }

    const initialLoading: Record<string, boolean> = {};
    for (const t of tables) {
      const id = t.id;
      if (id == null) continue;
      initialLoading[id] = true;
    }
    setRowsById({});
    setErrorById({});
    setLoadingById(initialLoading);

    const signal = { cancelled: false };
    void Promise.all(tables.map((t) => refreshTableLive(t, signal)));
    return () => {
      signal.cancelled = true;
    };
  }, [tables, refreshTableLive]);

  const handleRefreshAll = useCallback(() => {
    if (tables.length === 0) return;
    const seedLoading: Record<string, boolean> = {};
    for (const t of tables) {
      if (t.id != null) seedLoading[t.id] = true;
    }
    setLoadingById((prev) => ({ ...prev, ...seedLoading }));
    void Promise.all(tables.map((t) => refreshTableLive(t)));
  }, [tables, refreshTableLive]);

  const anyTableLoading = useMemo(
    () => tables.some((t) => t.id != null && loadingById[t.id]),
    [tables, loadingById],
  );

  const visibleTables = reorderMode ? reorderDraft : tables;

  useEffect(() => {
    const n = tables.length;
    if (n === 0) {
      setTableRowLayout((prev) => {
        if (prev == null || prev.length === 0) return prev;
        void persistTableRowLayout(null);
        return null;
      });
      return;
    }
    setTableRowLayout((prev) => {
      const normalized = normalizeChartRowLayout(n, prev);
      const next = normalized ?? defaultChartRowLayout(n);
      if (sameNumberArray(prev, next)) return prev;
      void persistTableRowLayout(next);
      return next;
    });
  }, [tables.length, persistTableRowLayout]);

  const layoutForDisplay = useMemo(() => {
    const n = visibleTables.length;
    if (n === 0) return null;
    if (tableRowLayout?.length) {
      const sum = layoutSum(tableRowLayout);
      if (sum === n) return tableRowLayout.map((x) => Math.max(1, Math.round(Number(x))));
      const coerced = normalizeChartRowLayout(n, tableRowLayout);
      if (coerced && layoutSum(coerced) === n) {
        return coerced.map((x) => Math.max(1, Math.round(Number(x))));
      }
    }
    return defaultChartRowLayout(n);
  }, [tableRowLayout, visibleTables.length]);

  const tableRowChunks = useMemo(() => {
    if (!layoutForDisplay?.length) return [];
    let offset = 0;
    const chunks: DashboardSavedSmartTable[][] = [];
    for (const rawSize of layoutForDisplay) {
      if (offset >= visibleTables.length) break;
      const size = Math.max(0, Math.round(Number(rawSize)));
      const take = Math.min(size, visibleTables.length - offset);
      if (take > 0) {
        chunks.push(visibleTables.slice(offset, offset + take));
        offset += take;
      }
    }
    if (offset < visibleTables.length) {
      chunks.push(visibleTables.slice(offset));
    }
    return chunks;
  }, [layoutForDisplay, visibleTables]);

  const openLineLayoutModal = useCallback(() => {
    const n = tables.length;
    if (n === 0) return;
    const L = tableRowLayout;
    if (L && L.length > 0 && layoutSum(L) === n) {
      setLineLayoutNumLines(L.length);
      setLineLayoutCounts(L.map((x) => Math.max(1, Math.round(Number(x)))));
    } else {
      const d = defaultChartRowLayout(n);
      setLineLayoutNumLines(d.length);
      setLineLayoutCounts(d.slice());
    }
    setLineLayoutOpen(true);
  }, [tables.length, tableRowLayout]);

  const closeLineLayoutModal = useCallback(() => {
    setLineLayoutOpen(false);
  }, []);

  const applyLineLayoutNumLines = useCallback((nextLines: number, tableCount: number) => {
    const capped = Math.max(1, Math.min(nextLines, tableCount));
    setLineLayoutNumLines(capped);
    setLineLayoutCounts(evenChartRows(tableCount, capped));
  }, []);

  const handleLineLayoutCountChange = useCallback(
    (lineIndex: number, newVal: number) => {
      const n = tables.length;
      if (n <= 0 || lineLayoutNumLines <= 1) return;
      setLineLayoutCounts((prev) =>
        rebalanceLineCountsAfterPick(n, lineLayoutNumLines, prev, lineIndex, newVal),
      );
    },
    [tables.length, lineLayoutNumLines],
  );

  const saveLineLayoutModal = useCallback(() => {
    const n = tables.length;
    if (n === 0) {
      setLineLayoutOpen(false);
      return;
    }
    if (lineLayoutNumLines <= 1) {
      setTableRowLayout([n]);
      void persistTableRowLayout([n]);
      setLineLayoutOpen(false);
      return;
    }
    const full = lineLayoutCounts
      .slice(0, lineLayoutNumLines)
      .map((x) => Math.max(1, Math.round(Number(x))));
    while (full.length < lineLayoutNumLines) full.push(1);
    const resolved =
      layoutSum(full) === n ? full : evenChartRows(n, lineLayoutNumLines);
    setTableRowLayout(resolved);
    void persistTableRowLayout(resolved);
    setLineLayoutOpen(false);
  }, [tables.length, lineLayoutNumLines, lineLayoutCounts, persistTableRowLayout]);

  const openDeleteModal = (id: string, title: string) => {
    setDeleteTarget({ id, title });
  };

  const closeDeleteModal = () => {
    if (deleteBusy) return;
    setDeleteTarget(null);
  };

  const confirmDeleteTable = async () => {
    if (!deleteTarget) return;
    setDeleteBusy(true);
    try {
      await dashboardSavedSmartTablesService.delete(deleteTarget.id);
      if (renamingId === deleteTarget.id) {
        setRenamingId(null);
        setRenameDraft('');
      }
      setDeleteTarget(null);
      await loadList();
    } catch {
      /* keep modal open silently — failure is rare and visible via the unchanged list */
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
      await dashboardSavedSmartTablesService.patch(id, { title: next });
      setTables((prev) => prev.map((row) => (row.id === id ? { ...row, title: next } : row)));
      cancelRename();
    } catch {
      /* ignore; minor — user can retry */
    } finally {
      setRenameSaving(false);
    }
  };

  const enterReorderMode = useCallback(() => {
    if (tables.length < 2) return;
    setLineLayoutOpen(false);
    setRenamingId(null);
    setRenameDraft('');
    setDeleteTarget(null);
    setReorderDraft(tables.slice());
    setReorderMode(true);
    setReorderError(null);
    setDragIndex(null);
    setDragOverIndex(null);
  }, [tables]);

  const exitReorderMode = useCallback(() => {
    setReorderMode(false);
    setReorderDraft([]);
    setDragIndex(null);
    setDragOverIndex(null);
    setReorderError(null);
  }, []);

  const moveDraftItem = useCallback((from: number, to: number) => {
    setReorderDraft((prev) => {
      if (from === to || from < 0 || to < 0 || from >= prev.length || to >= prev.length) {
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
      try {
        e.dataTransfer.setData('text/plain', String(idx));
      } catch {
        /* Safari quirk — ignore */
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
      .map((t) => t.id)
      .filter((id): id is string => typeof id === 'string' && id.length > 0);
    if (orderedIds.length === 0) {
      exitReorderMode();
      return;
    }
    setReorderSaving(true);
    setReorderError(null);
    try {
      await dashboardSavedSmartTablesService.reorder(orderedIds);
      setTables(reorderDraft.map((t, i) => ({ ...t, displayOrder: i })));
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
      <section className="db-saved-tables-section" aria-label="Saved tables">
        {headerLeading ? (
          <div className="db-saved-tables-toolbar">
            <div className="db-saved-tables-toolbar-leading">{headerLeading}</div>
          </div>
        ) : null}
        <div className="db-saved-tables-board">
          <div className="db-saved-table-error">{listError}</div>
        </div>
      </section>
    );
  }

  if (tables.length === 0) {
    if (emptyState) {
      return (
        <section className="db-saved-tables-section" aria-label="Saved smart tables">
          {headerLeading ? (
            <div className="db-saved-tables-toolbar">
              <div className="db-saved-tables-toolbar-leading">{headerLeading}</div>
            </div>
          ) : null}
          <div className="db-saved-tables-board db-saved-tables-board--empty">{emptyState}</div>
        </section>
      );
    }
    return null;
  }

  const canEnterReorder = tables.length >= 2 && !anyTableLoading;
  const sectionClassName = `db-saved-tables-section${
    reorderMode ? ' db-saved-tables-section--reorder' : ''
  }`;

  const lineLayoutTableCount = tables.length;
  const countsUi = (() => {
    const s = lineLayoutCounts.slice(0, lineLayoutNumLines);
    while (s.length < lineLayoutNumLines) s.push(1);
    return s;
  })();

  const lineLayoutInvalid =
    lineLayoutTableCount > 0 &&
    lineLayoutNumLines > 1 &&
    (countsUi.length !== lineLayoutNumLines ||
      layoutSum(countsUi) !== lineLayoutTableCount ||
      countsUi.some((c) => c < 1));

  function renderSavedTableCard(t: DashboardSavedSmartTable, idx: number): ReactNode {
    const id = t.id;
    if (id == null) return null;
    const rows = rowsById[id] ?? [];
    const err = errorById[id];
    const isLoading = !!loadingById[id];
    const isDragging = reorderMode && dragIndex === idx;
    const isDropTarget =
      reorderMode && dragIndex != null && dragOverIndex === idx && dragIndex !== idx;
    const dropAbove = isDropTarget && (dragIndex as number) > idx;
    const dropBelow = isDropTarget && (dragIndex as number) < idx;
    const cardClassName = [
      'db-saved-table-card',
      rows.length > 0 ? 'db-saved-table-card--ready' : 'db-saved-table-card--pending',
      reorderMode ? 'db-saved-table-card--reorder' : '',
      isDragging ? 'db-saved-table-card--dragging' : '',
      dropAbove ? 'db-saved-table-card--drop-above' : '',
      dropBelow ? 'db-saved-table-card--drop-below' : '',
    ]
      .filter(Boolean)
      .join(' ');
    return (
      <article
        key={id}
        className={cardClassName}
        draggable={reorderMode}
        onDragStart={reorderMode ? handleDragStart(idx) : undefined}
        onDragOver={reorderMode ? handleDragOver(idx) : undefined}
        onDragEnter={reorderMode ? handleDragOver(idx) : undefined}
        onDrop={reorderMode ? handleDrop(idx) : undefined}
        onDragEnd={reorderMode ? handleDragEnd : undefined}
      >
        <header className="db-saved-table-card-head">
          {!reorderMode && renamingId === id ? (
            <div className="db-saved-table-rename-editor">
              <input
                ref={renameInputRef}
                type="text"
                className="db-saved-table-rename-input"
                value={renameDraft}
                maxLength={512}
                disabled={renameSaving}
                aria-label="Table name"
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
              <div className="db-saved-table-rename-actions">
                <button
                  type="button"
                  className="db-saved-table-rename-save"
                  disabled={renameSaving || !renameDraft.trim()}
                  onClick={() => void commitRename(id)}
                >
                  {renameSaving ? 'Saving…' : 'Save'}
                </button>
                <button
                  type="button"
                  className="db-saved-table-rename-cancel"
                  disabled={renameSaving}
                  onClick={cancelRename}
                >
                  Cancel
                </button>
              </div>
            </div>
          ) : (
            <>
              <div className="db-saved-table-card-titles">
                <h3 className="db-saved-table-heading">{t.title}</h3>
              </div>
              {!reorderMode ? (
                <div className="db-saved-table-header-actions">
                  <button
                    type="button"
                    className="db-saved-table-rename-btn"
                    aria-label={`Rename table: ${t.title}`}
                    title="Rename table"
                    onClick={() => beginRename(id, t.title)}
                  >
                    <Pencil size={15} strokeWidth={1.85} aria-hidden />
                  </button>
                  <button
                    type="button"
                    className="db-saved-table-dismiss"
                    aria-label={`Delete table: ${t.title}`}
                    title="Delete table"
                    onClick={() => openDeleteModal(id, t.title)}
                  >
                    <Trash2 size={15} strokeWidth={1.85} aria-hidden />
                  </button>
                </div>
              ) : null}
            </>
          )}
        </header>
        {err ? (
          <div className="db-saved-table-error">{err}</div>
        ) : (
          <SavedTableBody rows={rows} isLoading={isLoading} />
        )}
        {reorderMode ? <div className="db-saved-table-reorder-overlay" aria-hidden /> : null}
      </article>
    );
  }

  return (
    <section className={sectionClassName} aria-label="Saved smart tables">
      <div className="db-saved-tables-toolbar">
        {headerLeading ? (
          <div className="db-saved-tables-toolbar-leading">{headerLeading}</div>
        ) : null}
        {reorderMode ? (
          <>
            <span className="db-saved-tables-toolbar-hint" role="status">
              Drag a card to a new position, then click <strong>Save order</strong>{' '}
              to apply.
            </span>
            <button
              type="button"
              className="db-saved-tables-toolbar-btn db-saved-tables-toolbar-btn-cancel"
              onClick={exitReorderMode}
              disabled={reorderSaving}
            >
              <X size={14} strokeWidth={2.2} aria-hidden />
              <span>Cancel</span>
            </button>
            <button
              type="button"
              className="db-saved-tables-toolbar-btn db-saved-tables-toolbar-btn-save"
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
              className="db-saved-tables-toolbar-btn db-saved-tables-toolbar-btn-rearrange"
              onClick={enterReorderMode}
              disabled={!canEnterReorder}
              aria-label="Rearrange the order of saved tables"
              title={
                tables.length < 2
                  ? 'Save at least two tables to enable rearranging'
                  : anyTableLoading
                    ? 'Wait for live data to finish loading…'
                    : 'Rearrange table order'
              }
            >
              <ArrowUpDown size={14} strokeWidth={2} aria-hidden />
              <span>Rearrange</span>
            </button>
            <button
              type="button"
              className="db-saved-tables-toolbar-btn db-saved-tables-toolbar-btn-line-layout"
              onClick={openLineLayoutModal}
              aria-label="Choose how many tables appear on each line"
              title="Choose how many tables appear on each line"
            >
              <LayoutGrid size={14} strokeWidth={2} aria-hidden />
              <span>Line layout</span>
            </button>
            <button
              type="button"
              className="db-saved-tables-refresh-all"
              onClick={handleRefreshAll}
              disabled={anyTableLoading}
              aria-label="Refresh live data for all saved tables"
              title={anyTableLoading ? 'Refreshing live data…' : 'Refresh live data for all tables'}
            >
              <RefreshCw
                size={14}
                strokeWidth={2}
                aria-hidden
                className={anyTableLoading ? 'db-saved-table-refresh-spin' : undefined}
              />
              <span>{anyTableLoading ? 'Refreshing…' : 'Refresh live data'}</span>
            </button>
          </>
        )}
      </div>
      <div className="db-saved-tables-board">
        {reorderError ? (
          <div className="db-saved-table-error db-saved-tables-reorder-error">{reorderError}</div>
        ) : null}
        <div className="db-saved-tables-grid db-saved-tables-grid--custom-rows">
          {layoutForDisplay && tableRowChunks.length > 0
            ? tableRowChunks.map((row, ri) => {
                const offset = layoutForDisplay.slice(0, ri).reduce((a, sz) => a + sz, 0);
                return (
                  <div
                    key={`table-row-${ri}`}
                    className="db-saved-tables-row"
                    style={
                      {
                        ['--db-saved-tables-row-cols' as string]: String(Math.max(1, row.length)),
                      } as CSSProperties
                    }
                  >
                    {row.map((t, j) => renderSavedTableCard(t, offset + j))}
                  </div>
                );
              })
            : null}
        </div>
      </div>

      <Modal
        isOpen={deleteTarget !== null}
        onClose={closeDeleteModal}
        title="Delete saved table?"
        subtitle={
          deleteTarget
            ? `“${deleteTarget.title}” will be deleted from your dashboard.`
            : undefined
        }
        overlayClassName="db-saved-table-delete-modal-overlay"
        contentClassName="db-saved-table-delete-modal"
        icon={<Trash2 size={22} color="#b91c1c" aria-hidden />}
        footer={
          <div className="db-saved-table-delete-modal-footer">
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
              onClick={() => void confirmDeleteTable()}
            >
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        }
      >
        <p className="db-saved-table-delete-modal-body">This action cannot be undone.</p>
      </Modal>

      <Modal
        isOpen={lineLayoutOpen}
        onClose={closeLineLayoutModal}
        title="Table line layout"
        subtitle="Choose how many lines you use and how many tables sit on each line. Order follows your saved list (use Rearrange to change it)."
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
            You have <strong>{lineLayoutTableCount}</strong> saved table
            {lineLayoutTableCount === 1 ? '' : 's'}.
          </p>

          <div className="db-saved-chart-line-layout-custom">
            <div className="db-saved-chart-line-layout-field">
              <label htmlFor="db-table-line-layout-num-lines">Number of lines</label>
              <select
                id="db-table-line-layout-num-lines"
                className="db-saved-chart-line-layout-select"
                value={lineLayoutNumLines}
                onChange={(e) =>
                  applyLineLayoutNumLines(
                    Number.parseInt(e.target.value, 10),
                    lineLayoutTableCount,
                  )
                }
              >
                {Array.from({ length: lineLayoutTableCount }, (_, i) => i + 1).map((k) => (
                  <option key={k} value={k}>
                    {k}
                  </option>
                ))}
              </select>
            </div>

            {lineLayoutNumLines <= 1 ? (
              <p className="db-saved-chart-line-layout-hint">
                All tables appear on a single full-width line.
              </p>
            ) : (
              <>
                {Array.from({ length: lineLayoutNumLines }, (_, i) => {
                  const maxV = maxChartsForLineFromFullCounts(
                    lineLayoutTableCount,
                    lineLayoutNumLines,
                    countsUi,
                    i,
                  );
                  const v = Math.min(countsUi[i] ?? 1, maxV);
                  return (
                    <div key={`table-line-count-${i}`} className="db-saved-chart-line-layout-field">
                      <label htmlFor={`db-table-line-count-${i}`}>Tables on line {i + 1}</label>
                      <select
                        id={`db-table-line-count-${i}`}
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
              Each line needs at least one table and the counts must add up to your total saved tables.
            </p>
          ) : null}
        </div>
      </Modal>
    </section>
  );
}
