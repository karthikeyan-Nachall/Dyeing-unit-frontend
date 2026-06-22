import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from './LoadingSpinner';
import { useToast } from './Toast';
import { batchService } from '../services/api';
import { getApiErrorMessage } from '../utils/utils';
import { Eye, Truck } from 'lucide-react';

export type BatchSummaryRow = {
  id: number;
  batchId: string;
  enquiryId?: number;
  enquiryItemId: number;
  quantity: number;
  status: string;
  displayStatus: string;
  deliveryChallanNo?: string;
  machineCode?: string;
  machineName?: string;
  runHours: number;
  routesCompleted: number;
  routesTotal: number;
  canMoveToDelivery: boolean;
  createdAt?: string;
};

type Props = {
  enquiryId: number;
  enquiryItemId: number;
  onRefresh?: () => void;
  onGoToDelivery?: () => void;
  returnTo?: 'production' | 'delivery';
};

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'delivered') return 'badge-success';
  if (s === 'ready for delivery') return 'badge-info';
  if (s === 'production complete') return 'badge-success';
  if (s === 'in progress') return 'badge-warning';
  return 'badge-pending';
}

export default function BatchProductionTable({
  enquiryId,
  enquiryItemId,
  onRefresh,
  onGoToDelivery,
  returnTo = 'production',
}: Props) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [rows, setRows] = useState<BatchSummaryRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [movingAll, setMovingAll] = useState(false);

  const allProductionComplete =
    rows.length > 0 &&
    rows.every((r) => r.canMoveToDelivery || r.displayStatus === 'Production Complete');

  const allMovedToDelivery =
    rows.length > 0 &&
    rows.every(
      (r) =>
        r.displayStatus === 'Ready for Delivery' || r.displayStatus === 'Delivered',
    );

  const showMoveAllButton =
    returnTo === 'production' &&
    rows.some((r) => r.canMoveToDelivery) &&
    rows.every((r) => r.canMoveToDelivery);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await batchService.listSummaries(enquiryItemId);
      setRows((Array.isArray(data) ? data : []) as BatchSummaryRow[]);
    } catch {
      addToast('error', 'Failed to load batches');
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [enquiryItemId, addToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const openBatch = (batchId: string) => {
    const params = new URLSearchParams({
      from: returnTo,
      enquiryId: String(enquiryId),
      itemId: String(enquiryItemId),
    });
    navigate(`/batch-details/${batchId}?${params.toString()}`);
  };

  const showMoveToDeliveryButton =
    returnTo === 'production' && (showMoveAllButton || allMovedToDelivery);

  const handleMoveToDelivery = async () => {
    const toMove = rows.filter((r) => r.canMoveToDelivery);
    if (toMove.length) {
      setMovingAll(true);
      try {
        for (const r of toMove) {
          await batchService.moveToDelivery(r.id);
        }
        addToast('success', `${toMove.length} batch(es) moved to delivery`);
        await load();
        onRefresh?.();
      } catch (err: unknown) {
        addToast('error', getApiErrorMessage(err, 'Failed to move batches to delivery'));
        return;
      } finally {
        setMovingAll(false);
      }
    }
    onGoToDelivery?.();
  };

  if (loading) return <LoadingSpinner />;

  if (rows.length === 0) {
    return (
      <div className="workflow-info-banner workflow-info-banner--warn">
        No batches yet. Split the lot into batches first.
      </div>
    );
  }

  return (
    <div className="batch-production-table-wrap">
      {returnTo === 'production' ? (
        <div className="batch-production-table-toolbar">
          {showMoveToDeliveryButton ? (
            <button
              type="button"
              className="btn btn-primary btn-sm"
              disabled={movingAll}
              onClick={() => void handleMoveToDelivery()}
            >
              {movingAll ? <LoadingSpinner size={16} /> : <Truck size={16} />}
              Move to delivery
            </button>
          ) : allProductionComplete && !allMovedToDelivery ? (
            <span className="workflow-muted" style={{ fontSize: 13 }}>
              Complete all route stages on each batch to enable move to delivery.
            </span>
          ) : null}
        </div>
      ) : null}

      <div className="wf-xls-table-wrap batch-production-table-wrap">
        <div className="wf-xls-table-scroll">
          <table className="wf-xls-table batch-production-table">
            <thead>
              <tr>
                <th>Batch ID</th>
                <th>Qty (kg)</th>
                <th>Machine</th>
                <th>Run hours</th>
                <th>Routes</th>
                <th>DC no</th>
                <th>Status</th>
                <th className="batch-production-table__actions-head">View</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="batch-production-table__batch-id">{r.batchId}</td>
                  <td>{r.quantity}</td>
                  <td className="batch-production-table__machine">
                    {r.machineCode ? (
                      <>
                        <strong>{r.machineCode}</strong>
                        {r.machineName ? (
                          <span className="workflow-muted batch-production-table__machine-name">
                            {r.machineName}
                          </span>
                        ) : null}
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td>{r.runHours > 0 ? `${r.runHours} h` : '—'}</td>
                  <td>{r.routesTotal > 0 ? `${r.routesCompleted}/${r.routesTotal}` : '—'}</td>
                  <td>{r.deliveryChallanNo || '—'}</td>
                  <td>
                    <span className={`badge ${statusBadgeClass(r.displayStatus)}`}>
                      {r.displayStatus}
                    </span>
                  </td>
                  <td className="batch-production-table__actions">
                    <button
                      type="button"
                      className="action-btn"
                      title="View production"
                      onClick={() => openBatch(r.batchId)}
                    >
                      <Eye size={16} />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
