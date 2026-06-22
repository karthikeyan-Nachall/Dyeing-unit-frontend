import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import LoadingSpinner from '../../components/LoadingSpinner';
import Modal from '../../components/Modal';
import QuotationRecipePreviewModal from '../../components/QuotationRecipePreviewModal';
import { useToast } from '../../components/Toast';
import QuotationWorkflow from '../../pages/QuotationWorkflow';
import {
  colorService,
  customerService,
  enquiryService,
  finishRouteService,
  orderService,
  processRouteService,
  quotationQueueService,
} from '../../services/api';
import type { ColorMaster, CustomerMaster, Enquiry, EnquiryItem, FinishRoute, Order, ProcessRoute } from '../../types/types';
import { formatEnquiryRef } from '../workflowStages';
import {
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
} from '../../utils/orderQuotationExport';
import { getApiErrorMessage } from '../../utils/utils';
import { Eye, FileSpreadsheet, FileText, Pencil, PackageCheck } from 'lucide-react';

type Props = {
  enquiryId: number;
  enquiryItemId: number;
  enquiry?: Enquiry | null;
  item?: EnquiryItem | null;
  quotationOrder?: Order | null;
  productionOrder?: Order | null;
  onRefresh: () => void;
};

const ORDER_INCLUDE = [
  { relation: 'customer' },
  { relation: 'mlrMaster', scope: { include: [{ relation: 'colorMaster' }] } },
  { relation: 'enquiryItem' },
] as const;

const QUOTATION_STATUS_OPTIONS = [
  { value: 5, label: 'Draft' },
  { value: 6, label: 'Sent' },
  { value: 7, label: 'Approved' },
] as const;

function formatCurrency(amount?: number | null): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(amount) || 0);
}

function formatDate(val?: string | null): string {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

function statusBadgeClass(status: number): string {
  if (status >= 7) return 'badge-success';
  if (status >= 6) return 'badge-info';
  return 'badge-pending';
}

function resolveQuotationStatus(itemStatus: number): number {
  if (itemStatus >= 7) return 7;
  if (itemStatus >= 6) return 6;
  return 5;
}

export default function WorkflowQuotationStage({
  enquiryId,
  enquiryItemId,
  enquiry,
  item,
  quotationOrder,
  productionOrder,
  onRefresh,
}: Props) {
  const { addToast } = useToast();
  const [, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [versions, setVersions] = useState<Order[]>([]);
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);
  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);
  const [previewIsLatest, setPreviewIsLatest] = useState(false);
  const [showEditModal, setShowEditModal] = useState(false);
  const [editOrderId, setEditOrderId] = useState<number | null>(null);
  const [forceNewVersionOnSave, setForceNewVersionOnSave] = useState(false);
  const [statusUpdating, setStatusUpdating] = useState(false);
  const [converting, setConverting] = useState(false);
  const [downloadingId, setDownloadingId] = useState<number | null>(null);

  const itemStatus = Number(item?.status ?? 0);
  const displayStatus = resolveQuotationStatus(itemStatus);

  const latestQuotation = useMemo(() => {
    if (versions.length) return versions[versions.length - 1];
    return quotationOrder;
  }, [versions, quotationOrder]);

  const historyRows = useMemo(() => {
    const list = versions.length ? [...versions] : quotationOrder ? [quotationOrder] : [];
    return list.sort((a, b) => Number(b.quotationVersion ?? 0) - Number(a.quotationVersion ?? 0));
  }, [versions, quotationOrder]);

  const subRef = formatEnquiryRef(enquiryId, item?.lineNo);
  const customer = enquiry?.companyName || enquiry?.customerName || '—';
  const fabric = item?.fabric?.fabricName || latestQuotation?.fabricType || '—';
  const color = item?.color?.colorName || '—';

  const loadData = useCallback(async () => {
    setLoading(true);
    try {
      const [vers, cust, col, proc, fin] = await Promise.all([
        quotationQueueService.listVersions(enquiryItemId).catch(() => []),
        customerService.getAll({ fields: { customerId: true, customerName: true } }),
        colorService.getAll({ fields: { colorMasterId: true, colorName: true } }),
        processRouteService.getAll(),
        finishRouteService.getAll(),
      ]);
      setVersions(Array.isArray(vers) ? vers : []);
      setCustomers(cust);
      setColors(col);
      setProcessRoutes(proc);
      setFinishRoutes(fin);
    } finally {
      setLoading(false);
    }
  }, [enquiryItemId]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadOrderForAction = async (orderId: number): Promise<Order | null> => {
    try {
      return await orderService.getById(orderId, { include: [...ORDER_INCLUDE] });
    } catch {
      addToast('error', 'Failed to load quotation');
      return null;
    }
  };

  const handlePreview = async (orderId: number, isLatest: boolean) => {
    const ord = await loadOrderForAction(orderId);
    if (ord) {
      setPreviewOrder(ord);
      setPreviewIsLatest(isLatest);
    }
  };

  const handleDownload = async (orderId: number, format: 'pdf' | 'excel') => {
    setDownloadingId(orderId);
    try {
      const ord = await loadOrderForAction(orderId);
      if (!ord) return;
      if (format === 'pdf') {
        await exportOrderQuotationToPdf(ord, customers, colors, addToast);
      } else {
        exportOrderQuotationToExcel(ord, customers, colors, addToast);
      }
    } finally {
      setDownloadingId(null);
    }
  };

  const handleStatusChange = async (nextStatus: number) => {
    if (!latestQuotation?.id) {
      addToast('error', 'Save a quotation before changing status');
      return;
    }
    if (nextStatus === itemStatus) return;

    if (nextStatus === 5 && itemStatus === 6) {
      setForceNewVersionOnSave(true);
    } else if (nextStatus !== 5) {
      setForceNewVersionOnSave(false);
    }

    setStatusUpdating(true);
    try {
      await enquiryService.patchItemStatus(enquiryId, enquiryItemId, { status: nextStatus });
      addToast(
        'success',
        `Quotation status updated to ${QUOTATION_STATUS_OPTIONS.find((o) => o.value === nextStatus)?.label ?? nextStatus}`,
      );
      onRefresh();
      void loadData();
      if (previewOrder) {
        const refreshed = await loadOrderForAction(previewOrder.id!);
        if (refreshed) setPreviewOrder(refreshed);
      }
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to update status'));
    } finally {
      setStatusUpdating(false);
    }
  };

  const handleEdit = (orderId: number) => {
    if (itemStatus === 6) {
      addToast('error', 'Sent quotations cannot be edited. Change status to Draft in preview first.');
      return;
    }
    if (itemStatus !== 5) {
      addToast('error', 'Only draft quotations can be edited');
      return;
    }
    setEditOrderId(orderId);
    setShowEditModal(true);
  };

  const handleMoveToOrder = async () => {
    if (productionOrder?.id) {
      addToast('info', `Order ${productionOrder.orderNo} already exists`);
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('stage', 'convert-order');
        return next;
      });
      return;
    }
    if (itemStatus < 7) {
      addToast('error', 'Approve the quotation before moving to order');
      return;
    }
    if (!latestQuotation?.id) {
      addToast('error', 'No quotation saved yet');
      return;
    }
    setConverting(true);
    try {
      const created = await orderService.convertFromQuotation(enquiryId, enquiryItemId);
      addToast(
        'success',
        `Order ${created.orderNo} created (DC: ${created.custDcNo ?? '—'}, PO: ${created.purchaseOrderNumber ?? '—'})`,
      );
      onRefresh();
      setSearchParams((prev) => {
        const next = new URLSearchParams(prev);
        next.set('stage', 'convert-order');
        return next;
      });
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to move to order'));
    } finally {
      setConverting(false);
    }
  };

  const closeEditModal = () => {
    setShowEditModal(false);
    setEditOrderId(null);
    void loadData();
    onRefresh();
  };

  const canEditLatest = itemStatus === 5 && Boolean(latestQuotation?.id);
  const canMoveToOrder = itemStatus >= 7 && Boolean(latestQuotation?.id);

  if (loading && !latestQuotation) {
    return (
      <div className="workflow-stage-panel">
        <LoadingSpinner />
      </div>
    );
  }

  return (
    <div className="workflow-stage-panel">
      <div className="workflow-stage-panel__intro wf-stage-intro--compact">
        <h4>Quotation</h4>
        <p>
          All quotation versions for this line. Open preview to change status. Approve before moving to order.
        </p>
      </div>

      {!latestQuotation ? (
        <div className="workflow-info-banner workflow-info-banner--warn">
          No quotation saved yet. Complete Rate Calculator and Lab Card, then create a quotation.
        </div>
      ) : (
        <>
          <div className="wf-xls-table-wrap">
            <div className="wf-xls-table-scroll">
              <table className="wf-xls-table wf-xls-table--quotation">
                <thead>
                  <tr>
                    <th>Quotation no</th>
                    <th>Version</th>
                    <th>Enquiry ID</th>
                    <th>Customer</th>
                    <th>Fabric</th>
                    <th>Color</th>
                    <th>Total rate</th>
                    <th>Status</th>
                    <th>Created</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {historyRows.map((q) => {
                    const isLatest = q.id === latestQuotation?.id;
                    const rowStatus = isLatest ? displayStatus : resolveQuotationStatus(itemStatus);
                    return (
                      <tr key={q.id} className={isLatest ? 'active-row' : undefined}>
                        <td className="wf-xls-table__primary">{q.orderNo || '—'}</td>
                        <td>V{q.quotationVersion ?? 1}{isLatest ? ' · Latest' : ''}</td>
                        <td>{subRef}</td>
                        <td>{customer}</td>
                        <td>{fabric}</td>
                        <td>{color}</td>
                        <td>{formatCurrency(q.calculatedRate ?? q.totalCost)}</td>
                        <td>
                          <span className={`badge ${statusBadgeClass(isLatest ? rowStatus : 5)}`}>
                            {isLatest
                              ? QUOTATION_STATUS_OPTIONS.find((o) => o.value === rowStatus)?.label ?? 'Draft'
                              : 'Archived'}
                          </span>
                        </td>
                        <td>{formatDate(q.createdAt)}</td>
                        <td>
                          <div className="action-btns wf-xls-actions">
                            <button
                              type="button"
                              className="action-btn"
                              title="Preview quotation"
                              onClick={() => void handlePreview(q.id!, isLatest)}
                            >
                              <Eye size={16} />
                            </button>
                            <button
                              type="button"
                              className="action-btn"
                              title="Download PDF"
                              disabled={downloadingId != null}
                              onClick={() => void handleDownload(q.id!, 'pdf')}
                            >
                              {downloadingId === q.id ? <LoadingSpinner size={16} /> : <FileText size={16} />}
                            </button>
                            <button
                              type="button"
                              className="action-btn"
                              title="Download Excel"
                              disabled={downloadingId != null}
                              onClick={() => void handleDownload(q.id!, 'excel')}
                            >
                              <FileSpreadsheet size={16} />
                            </button>
                            {isLatest ? (
                              <>
                                <button
                                  type="button"
                                  className="action-btn"
                                  disabled={!canEditLatest}
                                  title={itemStatus === 6 ? 'Change status to Draft in preview to edit' : 'Edit quotation'}
                                  onClick={() => handleEdit(q.id!)}
                                >
                                  <Pencil size={16} />
                                </button>
                                <button
                                  type="button"
                                  className="action-btn"
                                  disabled={!canMoveToOrder || converting}
                                  title="Move to order"
                                  onClick={() => void handleMoveToOrder()}
                                >
                                  {converting ? <LoadingSpinner size={16} /> : <PackageCheck size={16} />}
                                </button>
                              </>
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
          {historyRows.length > 1 ? (
            <p className="workflow-muted wf-history-note">
              {historyRows.length} quotation version(s) on file.
            </p>
          ) : null}
        </>
      )}

      {previewOrder ? (
        <QuotationRecipePreviewModal
          order={previewOrder}
          onClose={() => {
            setPreviewOrder(null);
            setPreviewIsLatest(false);
          }}
          customers={customers}
          colors={colors}
          processRoutes={processRoutes}
          finishRoutes={finishRoutes}
          addToast={addToast}
          itemStatus={itemStatus}
          onStatusChange={previewIsLatest ? handleStatusChange : undefined}
          statusUpdating={statusUpdating}
          showStatusControl={previewIsLatest}
        />
      ) : null}

      {showEditModal && editOrderId ? (
        <Modal
          isOpen
          onClose={closeEditModal}
          title={`Edit quotation ${latestQuotation?.orderNo ?? ''}`}
          width="min(1200px, 96vw)"
        >
          <QuotationWorkflow
            embedded
            enquiryId={enquiryId}
            enquiryItemId={enquiryItemId}
            quotationOrderId={editOrderId}
            forceNewVersionOnSave={forceNewVersionOnSave}
            onSaved={closeEditModal}
          />
        </Modal>
      ) : null}
    </div>
  );
}
