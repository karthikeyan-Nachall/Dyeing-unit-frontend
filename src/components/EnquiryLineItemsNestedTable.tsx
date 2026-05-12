import { Layers, Route, ChevronDown, ChevronRight } from 'lucide-react';
import type { EnquiryItem, FinishRoute, ProcessRoute } from '../types/types';
import { ENQUIRY_STATUS } from '../types/types';
import { getRouteEntriesForItem } from '../utils/enquiryRoutesDisplay';
import { Select } from "./ui/select";

export type EnquiryLineItemsNestedTableMode = 'editable' | 'readonly';

export type EnquiryLineItemsNestedTableProps = {
  enquiryNumericId: number;
  items: EnquiryItem[];
  processRoutes: ProcessRoute[];
  finishRoutes: FinishRoute[];
  mode: EnquiryLineItemsNestedTableMode;
  /** Highlight one line (e.g. Rate Calculator queue item). */
  highlightItemId?: number | null;
  onItemClick?: (item: EnquiryItem, index: number) => void;
  lotOptions?: { value: string; label: string }[];
  onPatchLotStatus?: (enquiryId: number, itemId: number, lotStatus: string) => Promise<void>;
  onPatchLineStatus?: (enquiryId: number, itemId: number, status: number) => Promise<void>;
};

function formatItemDt(dateVal?: string | Date | null): string {
  if (!dateVal) return '—';
  try {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

export default function EnquiryLineItemsNestedTable({
  enquiryNumericId,
  items,
  processRoutes,
  finishRoutes,
  mode,
  highlightItemId,
  onItemClick,
  lotOptions = [],
  onPatchLotStatus,
  onPatchLineStatus,
}: EnquiryLineItemsNestedTableProps) {
  const enqLabel = `ENQ${10000 + enquiryNumericId}`;

  return (
    <div className="enquiry-inner-viewport">
      <div className="enquiry-inner-grid-scroll">
        <table
          className="data-table enquiry-nested-items-table enquiry-line-items-nested-table"
          style={{ marginBottom: 0, borderCollapse: 'separate', borderSpacing: 0, tableLayout: 'fixed', width: 'max-content', minWidth: '100%' }}
        >
          <colgroup>
            <col style={{ width: 72 }} />
            <col style={{ width: 140 }} />
            <col style={{ width: 120 }} />
            <col style={{ width: 100 }} />
            <col style={{ width: 180 }} />
            <col style={{ width: 180 }} />
            <col style={{ width: 260 }} />
            <col style={{ width: 132 }} />
          </colgroup>
          <thead>
            <tr>
              <th>ID</th>
              <th>Fabric</th>
              <th>Color</th>
              <th>Weight</th>
              <th>Status</th>
              <th>Lot Status</th>
              <th>Process Routes</th>
              <th>Updated At</th>
            </tr>
          </thead>
          <tbody>
            {items && items.length > 0 ? (
              items.map((item, idx) => {
                const routeEntries = getRouteEntriesForItem(item, processRoutes, finishRoutes);
                const rowHi =
                  highlightItemId != null && Number(item.id) === Number(highlightItemId);
                const lineRef = `${enqLabel}-${item.lineNo ?? idx + 1}`;
                return (
                  <tr
                    key={item.id ?? idx}
                    onClick={() => onItemClick?.(item, idx)}
                    style={{
                      cursor: onItemClick ? 'pointer' : 'default',
                      ...(rowHi ? { background: 'rgba(14, 165, 233, 0.08)', boxShadow: 'inset 3px 0 0 0 #0ea5e9' } : {})
                    }}
                    className="enquiry-nested-row-hoverable"
                  >
                    <td
                      className="enquiry-nested-cell"
                      style={{ fontWeight: 700, color: '#0f172a' }}
                      title={item.id != null ? `Item #${item.id}` : lineRef}
                    >
                      {lineRef}
                    </td>
                    <td className="enquiry-nested-cell">
                      <span style={{ fontWeight: 500 }}>{item.fabric?.fabricName || '—'}</span>
                    </td>
                    <td className="enquiry-nested-cell">
                      <span>{item.color?.colorName || '—'}</span>
                    </td>
                    <td className="enquiry-nested-cell">
                      <span style={{ fontWeight: 600, color: '#475569' }}>
                        {item.weight != null ? `${item.weight} kg` : '—'}
                      </span>
                    </td>
                    <td className="enquiry-nested-cell" onClick={(e) => e.stopPropagation()}>
                      {onPatchLineStatus ? (
                        <Select
                          value={item.status ? String(item.status) : "1"}
                          onValueChange={(val) => onPatchLineStatus(enquiryNumericId, item.id!, Number(val))}
                          className="h-7 text-[11px]"
                          options={Object.entries(ENQUIRY_STATUS).map(([k, v]) => ({ value: k, label: v }))}
                        />
                      ) : (
                        <span style={{ fontSize: 11, color: '#64748b' }}>
                          {item.status != null
                            ? ENQUIRY_STATUS[item.status as keyof typeof ENQUIRY_STATUS] ?? item.status
                            : '—'}
                        </span>
                      )}
                    </td>
                    <td className="enquiry-nested-cell" onClick={(e) => e.stopPropagation()}>
                      {onPatchLotStatus ? (
                        <Select
                          value={item.lotStatus || "Lot Not Received"}
                          onValueChange={(val) => onPatchLotStatus(enquiryNumericId, item.id!, val)}
                          className="h-7 text-[11px]"
                          options={lotOptions}
                        />
                      ) : (
                        <span style={{ fontSize: 11, color: '#64748b' }}>{item.lotStatus || '—'}</span>
                      )}
                    </td>
                    <td className="enquiry-nested-cell enquiry-nested-routes-cell">
                      <span className="enquiry-route-badges">
                        {routeEntries.map((e) => (
                          <span
                            key={e.key}
                            className={`enquiry-route-badge enquiry-route-badge--${e.kind}`}
                            title={e.name}
                          >
                            {e.name}
                          </span>
                        ))}
                        {routeEntries.length === 0 ? (
                          <span className="enquiry-routes-sequence enquiry-routes-sequence--empty">—</span>
                        ) : null}
                      </span>
                    </td>
                    <td className="enquiry-nested-cell enquiry-nested-cell--muted" style={{ fontSize: 11 }}>
                      {item.updatedAt ? formatItemDt(item.updatedAt) : '—'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                  No items specified for this enquiry.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
