import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../../components/LoadingSpinner';
import DeliveryInvoicePreviewModal from '../../components/DeliveryInvoicePreviewModal';
import type { BatchSummaryRow } from '../../components/BatchProductionTable';
import { useToast } from '../../components/Toast';
import { batchService, deliveryService } from '../../services/api';
import type { DeliveryContext } from '../../utils/deliveryInvoiceExport';
import { exportDeliveryInvoiceToPdf } from '../../utils/deliveryInvoiceExport';
import { getApiErrorMessage } from '../../utils/utils';
import { Eye, FileText, Truck } from 'lucide-react';

type Props = {
  enquiryItemId: number;
  enquiryId: number;
  onRefresh?: () => void;
};

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'delivered') return 'badge-success';
  if (s === 'ready for delivery') return 'badge-info';
  return 'badge-warning';
}

function formatCurrency(amount?: number | null): string {
  return new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' }).format(Number(amount) || 0);
}

export default function WorkflowDeliveryStage({ enquiryItemId, enquiryId, onRefresh }: Props) {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [rows, setRows] = useState<BatchSummaryRow[]>([]);
  const [context, setContext] = useState<DeliveryContext | null>(null);
  const [loading, setLoading] = useState(true);
  const [markingId, setMarkingId] = useState<number | null>(null);
  const [generating, setGenerating] = useState(false);
  const [previewInvoice, setPreviewInvoice] = useState<DeliveryContext | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [data, ctx] = await Promise.all([
        deliveryService.listBatches(enquiryId, enquiryItemId),
        deliveryService.getContext(enquiryId, enquiryItemId).catch(() => null),
      ]);
      setRows(data as BatchSummaryRow[]);
      setContext(ctx);
    } finally {
      setLoading(false);
    }
  }, [enquiryId, enquiryItemId]);

  useEffect(() => {
    void load();
  }, [load]);

  const openBatch = (batchId: string) => {
    const params = new URLSearchParams({
      from: 'delivery',
      enquiryId: String(enquiryId),
      itemId: String(enquiryItemId),
    });
    navigate(`/batch-details/${batchId}?${params.toString()}`);
  };

  const handleMarkDelivered = async (id: number) => {
    setMarkingId(id);
    try {
      await batchService.markDelivered(id);
      addToast('success', 'Batch marked as delivered');
      await load();
      onRefresh?.();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to mark delivered'));
    } finally {
      setMarkingId(null);
    }
  };

  const handleGenerateInvoice = async () => {
    if (!context?.allBatchesDelivered) {
      addToast('error', 'All batches must be delivered before generating invoice');
      return;
    }
    setGenerating(true);
    try {
      const res = await deliveryService.generateInvoice(enquiryId, enquiryItemId);
      const merged = {
        ...res.context,
        invoice: {
          id: res.data.id,
          invoiceNo: res.data.invoiceNo,
          createdAt: res.data.createdAt,
        },
      };
      setContext(merged);
      addToast('success', `Invoice ${res.data.invoiceNo} generated`);
      await exportDeliveryInvoiceToPdf(merged, addToast);
      onRefresh?.();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to generate invoice'));
    } finally {
      setGenerating(false);
    }
  };

  const allDelivered = context?.allBatchesDelivered ?? false;
  const hasInvoice = Boolean(context?.invoice?.invoiceNo);

  return (
    <div className="workflow-stage-panel">
      <div className="workflow-stage-panel__intro">
        <h4>Delivery</h4>
        <p>Batches moved from production. Mark delivered when dispatch is complete, then generate invoice.</p>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 8, alignItems: 'center' }}>
          <button type="button" className="btn btn-secondary btn-sm" onClick={() => navigate('/delivery')}>
            <Truck size={14} /> Open full delivery section
          </button>
          {context?.totalAmount != null ? (
            <span className="badge badge-info" style={{ padding: '6px 12px' }}>
              Total: {formatCurrency(context.totalAmount)}
            </span>
          ) : null}
          {hasInvoice ? (
            <span className="badge badge-success" style={{ padding: '6px 12px' }}>
              Invoice {context?.invoice?.invoiceNo}
            </span>
          ) : null}
        </div>
      </div>

      {loading ? (
        <LoadingSpinner />
      ) : rows.length === 0 ? (
        <div className="workflow-info-banner workflow-info-banner--warn">
          No batches in delivery yet. Complete production routes and use Move to delivery.
        </div>
      ) : (
        <>
          <div className="wf-xls-table-wrap">
            <table className="wf-xls-table">
              <thead>
                <tr>
                  <th>Batch ID</th>
                  <th>Machine</th>
                  <th>Hours</th>
                  <th>Qty</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((b) => (
                  <tr key={b.id}>
                    <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{b.batchId}</td>
                    <td>{b.machineCode ?? '—'}</td>
                    <td>{b.runHours > 0 ? `${b.runHours} h` : '—'}</td>
                    <td>{b.quantity}</td>
                    <td><span className={`badge ${statusBadgeClass(b.displayStatus)}`}>{b.displayStatus}</span></td>
                    <td>
                      <div className="action-btns">
                        <button type="button" className="action-btn" title="View batch" onClick={() => openBatch(b.batchId)}>
                          <Eye size={16} />
                        </button>
                        {b.displayStatus === 'Ready for Delivery' ? (
                          <button
                            type="button"
                            className="action-btn"
                            title="Mark delivered"
                            disabled={markingId === b.id}
                            onClick={() => void handleMarkDelivered(b.id)}
                          >
                            {markingId === b.id ? <LoadingSpinner size={16} /> : <Truck size={16} />}
                          </button>
                        ) : null}
                        {allDelivered && !hasInvoice && rows[0]?.id === b.id ? (
                          <button
                            type="button"
                            className="action-btn"
                            title="Generate invoice"
                            disabled={generating}
                            onClick={() => void handleGenerateInvoice()}
                          >
                            {generating ? <LoadingSpinner size={16} /> : <FileText size={16} />}
                          </button>
                        ) : null}
                        {hasInvoice && context ? (
                          <button
                            type="button"
                            className="action-btn"
                            title="Preview invoice"
                            onClick={() => setPreviewInvoice(context)}
                          >
                            <FileText size={16} />
                          </button>
                        ) : null}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {allDelivered && !hasInvoice ? (
            <div style={{ marginTop: 16 }}>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={generating}
                onClick={() => void handleGenerateInvoice()}
              >
                {generating ? <LoadingSpinner size={16} /> : <FileText size={14} />}
                Generate invoice
              </button>
            </div>
          ) : null}
        </>
      )}

      {previewInvoice ? (
        <DeliveryInvoicePreviewModal context={previewInvoice} onClose={() => setPreviewInvoice(null)} />
      ) : null}
    </div>
  );
}
