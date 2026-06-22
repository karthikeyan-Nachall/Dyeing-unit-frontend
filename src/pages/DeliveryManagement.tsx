import { useCallback, useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import LoadingSpinner from '../components/LoadingSpinner';
import type { BatchSummaryRow } from '../components/BatchProductionTable';
import EnquiryLineFilterBar from '../components/EnquiryLineFilterBar';
import { useToast } from '../components/Toast';
import { batchService, deliveryService, enquiryService, orderService } from '../services/api';
import type { DeliveryContext } from '../utils/deliveryInvoiceExport';
import { exportDeliveryInvoiceToPdf } from '../utils/deliveryInvoiceExport';
import type { Enquiry, Order } from '../types/types';
import { formatEnquiryRef } from '../workflow/workflowStages';
import { getApiErrorMessage } from '../utils/utils';
import { Eye, FileText, Truck } from 'lucide-react';

function formatCurrency(amount?: number | null): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(amount) || 0);
}

function statusBadgeClass(status: string): string {
  const s = status.toLowerCase();
  if (s === 'delivered') return 'badge-success';
  if (s === 'ready for delivery') return 'badge-info';
  return 'badge-warning';
}

export default function DeliveryManagement() {
  const { addToast } = useToast();
  const navigate = useNavigate();

  const [loadingEnquiries, setLoadingEnquiries] = useState(true);
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [selectedEnquiryId, setSelectedEnquiryId] = useState<number>(0);
  const [selectedItemId, setSelectedItemId] = useState<number>(0);
  const [productionOrder, setProductionOrder] = useState<Order | null>(null);
  const [context, setContext] = useState<DeliveryContext | null>(null);
  const [batchRows, setBatchRows] = useState<BatchSummaryRow[]>([]);
  const [loadingContext, setLoadingContext] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [markingId, setMarkingId] = useState<number | null>(null);

  useEffect(() => {
    void (async () => {
      setLoadingEnquiries(true);
      try {
        const data = await enquiryService.getAll({
          order: ['id DESC'],
          limit: 200,
          include: [
            {
              relation: 'items',
              scope: { include: [{ relation: 'fabric' }, { relation: 'color' }] },
            },
          ],
        });
        setEnquiries(Array.isArray(data) ? data : []);
      } catch {
        addToast('error', 'Failed to load enquiries');
      } finally {
        setLoadingEnquiries(false);
      }
    })();
  }, [addToast]);

  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => Number(e.id) === selectedEnquiryId) ?? null,
    [enquiries, selectedEnquiryId],
  );

  const loadContext = useCallback(async () => {
    if (!selectedEnquiryId || !selectedItemId) {
      setContext(null);
      setProductionOrder(null);
      setBatchRows([]);
      return;
    }
    setLoadingContext(true);
    try {
      const [ctx, orders, batches] = await Promise.all([
        deliveryService.getContext(selectedEnquiryId, selectedItemId),
        orderService.getAll({
          where: { enquiryItemId: selectedItemId, orderType: 'ORDER' },
          order: ['id DESC'],
          limit: 1,
        }),
        deliveryService.listBatches(selectedEnquiryId, selectedItemId),
      ]);
      setContext(ctx);
      setProductionOrder(Array.isArray(orders) && orders.length ? orders[0] : null);
      setBatchRows(batches as BatchSummaryRow[]);
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to load delivery data'));
      setContext(null);
      setBatchRows([]);
    } finally {
      setLoadingContext(false);
    }
  }, [selectedEnquiryId, selectedItemId, addToast]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const openBatch = (batchId: string) => {
    const params = new URLSearchParams({
      from: 'delivery',
      enquiryId: String(selectedEnquiryId),
      itemId: String(selectedItemId),
    });
    navigate(`/batch-details/${batchId}?${params.toString()}`);
  };

  const handleMarkDelivered = async (id: number) => {
    setMarkingId(id);
    try {
      await batchService.markDelivered(id);
      addToast('success', 'Batch marked as delivered');
      await loadContext();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to mark delivered'));
    } finally {
      setMarkingId(null);
    }
  };

  const handleGenerateInvoice = async () => {
    if (!selectedEnquiryId || !selectedItemId) return;
    if (!context?.allBatchesDelivered) {
      addToast('error', 'All batches must be delivered before generating invoice');
      return;
    }
    setGenerating(true);
    try {
      const res = await deliveryService.generateInvoice(selectedEnquiryId, selectedItemId);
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
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to generate invoice'));
    } finally {
      setGenerating(false);
    }
  };

  const subRef = selectedItemId && selectedEnquiryId
    ? formatEnquiryRef(selectedEnquiryId, selectedEnquiry?.items?.find((i) => i.id === selectedItemId)?.lineNo)
    : '';

  return (
    <div className="page-content workflow-page">
      <div className="workflow-page__title-row">
        <div>
          <h2>Delivery</h2>
          <p>Select enquiry, order, and sub ID to manage delivery batches and invoices.</p>
        </div>
      </div>

      <EnquiryLineFilterBar
        mode="line"
        enquiries={enquiries}
        loading={loadingEnquiries}
        selectedEnquiryId={selectedEnquiryId}
        selectedItemId={selectedItemId}
        onEnquiryChange={(id) => {
          setSelectedEnquiryId(id);
          setSelectedItemId(0);
        }}
        onItemChange={setSelectedItemId}
        onClear={() => {
          setSelectedEnquiryId(0);
          setSelectedItemId(0);
        }}
      />

      {!selectedItemId ? (
        <div className="workflow-info-banner">
          <Truck size={18} /> Select an enquiry and sub ID to view delivery batches.
        </div>
      ) : loadingContext ? (
        <LoadingSpinner />
      ) : (
        <>
          <div className="erp-table-shell workflow-convert-table-wrap">
            <div className="erp-table-scroll">
              <table className="data-table erp-data-table workflow-convert-table">
                <thead>
                  <tr>
                    <th>Batch ID</th>
                    <th>Machine</th>
                    <th>Run hours</th>
                    <th>Qty (kg)</th>
                    <th>Delivery challan</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {batchRows.length === 0 ? (
                    <tr>
                      <td colSpan={7} className="empty-state">
                        No batches in delivery yet. Move batches from production when routes are complete.
                      </td>
                    </tr>
                  ) : (
                    batchRows.map((b) => (
                      <tr key={b.id}>
                        <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{b.batchId}</td>
                        <td>
                          {b.machineCode ? (
                            <>
                              <strong>{b.machineCode}</strong>
                              {b.machineName ? <span className="workflow-muted"> · {b.machineName}</span> : null}
                            </>
                          ) : (
                            '—'
                          )}
                        </td>
                        <td>{b.runHours > 0 ? `${b.runHours} h` : '—'}</td>
                        <td>{b.quantity}</td>
                        <td>{b.deliveryChallanNo || '—'}</td>
                        <td>
                          <span className={`badge ${statusBadgeClass(b.displayStatus)}`}>{b.displayStatus}</span>
                        </td>
                        <td>
                          <div className="action-btns" style={{ flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className="action-btn"
                              title="View production"
                              onClick={() => openBatch(b.batchId)}
                            >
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
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>

          {context ? (
            <div style={{ marginTop: 16, display: 'flex', flexWrap: 'wrap', gap: 12, alignItems: 'center' }}>
              <div className="workflow-muted" style={{ fontSize: 14 }}>
                Total: <strong>{formatCurrency(context.totalAmount)}</strong>
                {context.amountInWords ? (
                  <span style={{ display: 'block', marginTop: 4 }}>{context.amountInWords}</span>
                ) : null}
              </div>
              {context.invoice?.invoiceNo ? (
                <>
                  <span className="badge badge-success">Invoice {context.invoice.invoiceNo}</span>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => void exportDeliveryInvoiceToPdf(context, addToast)}
                  >
                    <FileText size={16} /> Download invoice
                  </button>
                </>
              ) : context.allBatchesDelivered ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  disabled={generating}
                  onClick={() => void handleGenerateInvoice()}
                >
                  {generating ? <LoadingSpinner size={16} /> : <FileText size={16} />}
                  Generate invoice
                </button>
              ) : (
                <div className="workflow-info-banner workflow-info-banner--warn">
                  Mark all batches delivered before generating invoice.
                </div>
              )}
            </div>
          ) : null}
        </>
      )}
    </div>
  );
}
