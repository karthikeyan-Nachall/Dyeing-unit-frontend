import type { EnquiryItem, FinishRoute, ProcessRoute } from '../types/types';
import { labCardStatusBadgeClass } from '../types/types';
import { getRouteEntriesForItem } from '../utils/enquiryRoutesDisplay';
import { Select } from './ui/select';

export type EnquiryLineItemsNestedTableMode = 'editable' | 'readonly';

export type EnquiryLineItemsNestedTableProps = {
  enquiryNumericId: number;
  items: EnquiryItem[];
  processRoutes: ProcessRoute[];
  finishRoutes: FinishRoute[];
  mode: EnquiryLineItemsNestedTableMode;
  highlightItemId?: number | null;
  onItemClick?: (item: EnquiryItem, index: number) => void;
  lotOptions?: { value: string; label: string }[];
  onPatchLotStatus?: (enquiryId: number, itemId: number, lotStatus: string) => Promise<void>;
  labCardStatusByItemId?: Record<number, string | null>;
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
  labCardStatusByItemId = {},
}: EnquiryLineItemsNestedTableProps) {
  const enqLabel = `ENQ${10000 + enquiryNumericId}`;

  return (
    <div className="enquiry-inner-viewport">
      <div className="enquiry-inner-grid-scroll">
        <table className="data-table erp-data-table enquiry-nested-items-table enquiry-line-items-nested-table">
          <thead>
            <tr>
              <th>Sub ID</th>
              <th>Fabric</th>
              <th>Color</th>
              <th>Weight</th>
              <th>Lab card</th>
              <th>Lot status</th>
              <th>Process routes</th>
              <th>Updated</th>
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
                      ...(rowHi ? { background: 'rgba(14, 165, 233, 0.08)', boxShadow: 'inset 3px 0 0 0 #0ea5e9' } : {}),
                    }}
                  >
                    <td className="enquiry-nested-cell enquiry-nested-cell--id">{lineRef}</td>
                    <td className="enquiry-nested-cell">{item.fabric?.fabricName || '—'}</td>
                    <td className="enquiry-nested-cell">{item.color?.colorName || '—'}</td>
                    <td className="enquiry-nested-cell">
                      {item.weight != null ? `${item.weight} kg` : '—'}
                    </td>
                    <td className="enquiry-nested-cell">
                      {item.id != null && labCardStatusByItemId[item.id] ? (
                        <span className={`badge ${labCardStatusBadgeClass(labCardStatusByItemId[item.id])}`}>
                          {labCardStatusByItemId[item.id]}
                        </span>
                      ) : (
                        '—'
                      )}
                    </td>
                    <td className="enquiry-nested-cell" onClick={(e) => e.stopPropagation()}>
                      {mode === 'editable' && onPatchLotStatus ? (
                        <Select
                          value={item.lotStatus || 'Lot Not Received'}
                          onValueChange={(val) => onPatchLotStatus(enquiryNumericId, item.id!, val)}
                          className="h-7 text-[11px]"
                          options={lotOptions}
                        />
                      ) : (
                        item.lotStatus || '—'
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
                        {routeEntries.length === 0 ? '—' : null}
                      </span>
                    </td>
                    <td className="enquiry-nested-cell enquiry-nested-cell--muted">
                      {item.updatedAt ? formatItemDt(item.updatedAt) : '—'}
                    </td>
                  </tr>
                );
              })
            ) : (
              <tr>
                <td colSpan={8} className="enquiry-nested-empty">
                  No line items for this enquiry.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
