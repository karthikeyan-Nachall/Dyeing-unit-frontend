import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import Modal from '../components/Modal';
import QuotationRecipePreviewModal from '../components/QuotationRecipePreviewModal';
import { useToast } from '../components/Toast';
import { Select } from '../components/ui/select';
import {
  colorService,
  customerService,
  enquiryService,
  finishRouteService,
  orderService,
  processRouteService,
  quotationQueueService,
  batchService,
} from '../services/api';
import type { ColorMaster, CustomerMaster, FinishRoute, Order, ProcessRoute, QuotationQueueRow } from '../types/types';
import { ENQUIRY_STATUS } from '../types/types';
import {
  colorNamesForOrder,
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
} from '../utils/orderQuotationExport';
import {
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Printer,
  Layers,
  Factory,
  CheckCircle2,
  Navigation,
  Search,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import BatchManagementPanel from '../components/BatchManagementPanel';

const PAGE_SIZE = 12;

const TAB_STATUSES = [
  { value: 10, label: 'Start Production' },
  { value: 11, label: 'Production In Progress' },
  { value: 12, label: 'Delivered' },
] as const;

const LOT_ROW_OPTIONS = [
  { value: 'Lot Not Received', label: 'Lot Not Received' },
  { value: 'Lot In', label: 'Lot In' },
  { value: 'Lot Out', label: 'Lot Out' },
];

const ORDER_INCLUDE = [
  { relation: 'customer' },
  { relation: 'mlrMaster', scope: { include: [{ relation: 'colorMaster' }] } },
  { relation: 'enquiryItem' },
] as const;

function formatCurrency(amount?: number | null): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(amount) || 0);
}

function formatDateTime(dateVal?: string | null): string {
  if (!dateVal) return '—';
  try {
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) return '—';
    const corrected = new Date(d.getTime() + 5.5 * 60 * 60 * 1000);
    return corrected.toLocaleString('en-IN', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    });
  } catch {
    return '—';
  }
}

function getLotStatusBadgeClass(status?: string) {
  switch (status) {
    case 'Lot In': return 'badge-success';
    case 'Lot Out': return 'badge-warning';
    case 'Lot Not Received': return 'badge-error';
    default: return 'badge-info';
  }
}

function routeLine(ids: number[] | undefined, routes: Array<ProcessRoute | FinishRoute>): string {
  if (!ids?.length) return '—';
  const names = ids
    .map((id) => routes.find((x) => Number(x.routeId) === Number(id))?.routeName ?? null)
    .filter(Boolean) as string[];
  return names.length ? names.join(' → ') : '—';
}

export default function JobSection() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canRead = hasPermission('Orders', 'read');
  const canChangeItemStatus = hasPermission('Enquiry', 'change_status');
  const canUpdateEnquiry = hasPermission('Enquiry', 'update');

  const [tabStatus, setTabStatus] = useState<number>(10);
  const [rows, setRows] = useState<QuotationQueueRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [searchApplied, setSearchApplied] = useState('');
  const [searchInput, setSearchInput] = useState('');
  const [loading, setLoading] = useState(false);

  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);

  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);

  const [batchHistoryRow, setBatchHistoryRow] = useState<QuotationQueueRow | null>(null);
  const [batches, setBatches] = useState<any[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);

  const [selectedBatchItem, setSelectedBatchItem] = useState<QuotationQueueRow | null>(null);

  useEffect(() => {
    customerService.getAll().then(setCustomers).catch(() => {});
    colorService.getAll().then(setColors).catch(() => {});
    processRouteService.getAll().then(setProcessRoutes).catch(() => {});
    finishRouteService.getAll().then(setFinishRoutes).catch(() => {});
  }, []);

  const fetchList = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const data = await quotationQueueService.list({
        skip: page * PAGE_SIZE,
        limit: PAGE_SIZE,
        search: searchApplied || undefined,
        itemStatus: tabStatus,
        sortOrder: 'DESC',
      });
      setRows(data.rows);
      setTotal(data.total);
    } catch {
      addToast('error', 'Failed to load production queue');
    } finally {
      setLoading(false);
    }
  }, [canRead, page, searchApplied, tabStatus, addToast]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  useEffect(() => {
    setPage(0);
  }, [tabStatus]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearchApplied(searchInput.trim());
      setPage(0);
    }, 320);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const statusOptions = useMemo(
    () =>
      Object.keys(ENQUIRY_STATUS).map((k) => ({
        value: k,
        label: ENQUIRY_STATUS[Number(k) as keyof typeof ENQUIRY_STATUS],
      })),
    [],
  );

  const loadOrderForQuotation = async (quotationOrderId: number): Promise<Order | null> => {
    try {
      return await orderService.getById(quotationOrderId, {
        include: [...ORDER_INCLUDE],
      });
    } catch {
      addToast('error', 'Failed to load quotation');
      return null;
    }
  };

  const handleViewQuotation = async (item: QuotationQueueRow) => {
    try {
      const iid = item.enquiryItemId;
      if (!iid) return;

      const history = await orderService.getAll({
        where: { enquiryItemId: iid },
        order: ['quotationVersion DESC', 'createdAt DESC'],
        limit: 1,
      });
      if (history.length > 0) {
        const full = await orderService.getById(history[0].id!, { include: [...ORDER_INCLUDE] });
        setPreviewOrder(full);
      } else {
        addToast('info', 'No recipe saved yet for this item.');
      }
    } catch {
      addToast('error', 'Failed to load recipe preview');
    }
  };

  const exportPdfRow = async (r: QuotationQueueRow) => {
    if (!r.quotationOrderId) {
      addToast('error', 'No quotation to export');
      return;
    }
    const ord = await loadOrderForQuotation(r.quotationOrderId);
    if (ord) exportOrderQuotationToPdf(ord, customers, colors, addToast);
  };

  const exportExcelRow = async (r: QuotationQueueRow) => {
    if (!r.quotationOrderId) {
      addToast('error', 'No quotation to export');
      return;
    }
    const ord = await loadOrderForQuotation(r.quotationOrderId);
    if (ord) exportOrderQuotationToExcel(ord, customers, colors, addToast);
  };

  const printRow = async (r: QuotationQueueRow) => {
    if (!r.quotationOrderId) {
      addToast('error', 'No quotation to print');
      return;
    }
    const ord = await loadOrderForQuotation(r.quotationOrderId);
    if (ord) {
      setPreviewOrder(ord);
      setTimeout(() => window.print(), 500);
    }
  };

  const openBatchHistory = async (r: QuotationQueueRow) => {
    setBatchHistoryRow(r);
    setBatches([]);
    setHistoryLoading(true);
    try {
      const data = await batchService.list(r.enquiryItemId);
      setBatches(data);
    } catch {
      addToast('error', 'Failed to load batch history');
    } finally {
      setHistoryLoading(false);
    }
  };

  if (!canRead) {
    return (
      <div className="page-content center-flex">
        <ClipboardList size={40} className="text-muted mb-3" />
        <p>You do not have permission to view the production queue.</p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const cellNowrap: CSSProperties = {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 200,
    verticalAlign: 'middle',
  };

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Production' }, { label: 'Queue', active: true }]}
        onSearch={setSearchInput}
        searchPlaceholder="Search jobs by client, fabric, color..."
        toolbarBeforeSearch={
          <div className="erp-filter-shell__tabs" style={{ border: 'none', background: 'transparent', padding: 0, margin: 0, display: 'flex', gap: '8px' }}>
            {TAB_STATUSES.map((t) => (
              <button
                key={t.value}
                type="button"
                className={`erp-stage-tab ${tabStatus === t.value ? 'is-active' : ''}`}
                onClick={() => setTabStatus(t.value)}
                style={{ height: '32px', fontSize: '11px' }}
              >
                {t.label}
              </button>
            ))}
          </div>
        }
        actions={
          <span className="erp-pill erp-pill--jobs">
            <Factory size={14} aria-hidden /> {total} jobs
          </span>
        }
      />

      <div className="page-content job-section-erp" style={selectedBatchItem ? { height: 'calc(100vh - 92px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' } : {}}>
        <div className={selectedBatchItem ? 'page-grid h-full' : ''} style={selectedBatchItem ? { gridTemplateColumns: '1fr 400px', gap: '24px', flex: 1, minHeight: 0 } : {}}>
          {/* Main List */}
          <div className={selectedBatchItem ? "flex flex-col h-full overflow-hidden" : ""}>

            {loading && rows.length === 0 ? (
              <LoadingSpinner />
            ) : (
              <div className="erp-table-shell" style={selectedBatchItem ? { flex: 1, display: 'flex', flexDirection: 'column', minHeight: 0 } : {}}>
                <div className="erp-table-scroll" style={selectedBatchItem ? { flex: 1, minHeight: 0, maxHeight: 'none' } : {}}>
                  <table
                    className="data-table erp-data-table"
                    style={{
                      width: '100%',
                      minWidth: selectedBatchItem ? 1400 : 1980,
                    }}
                  >
                  <thead>
                    <tr>
                      <th style={{ width: 110 }}>Job ID</th>
                      <th style={{ width: 180 }}>Company</th>
                      <th style={{ width: 180 }}>Status</th>
                      <th style={{ width: 130 }}>Lot Status</th>
                      <th style={{ width: 70 }}>Qty</th>
                      <th style={{ width: 140 }}>Fabric</th>
                      <th style={{ width: 140 }}>Color</th>
                      {!selectedBatchItem && <th style={{ width: 220 }}>Process Route</th>}
                      {!selectedBatchItem && <th style={{ width: 200 }}>Finish Route</th>}
                      <th style={{ width: 100 }}>Rate</th>
                      <th style={{ width: 180 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {rows.length === 0 ? (
                      <tr>
                        <td colSpan={selectedBatchItem ? 10 : 12} className="empty-state">
                          <p>No jobs in this status.</p>
                        </td>
                      </tr>
                    ) : (
                      rows.map((r) => (
                        <tr key={`${r.enquiryId}-${r.enquiryItemId}`} className={selectedBatchItem?.enquiryItemId === r.enquiryItemId ? "active-row" : ""}>
                          <td style={{ ...cellNowrap, fontWeight: 700 }}>
                            ENQ{10000 + r.enquiryId}-{r.lineNo ?? '—'}
                          </td>
                          <td style={cellNowrap} title={r.companyName || undefined}>
                            {r.companyName || '—'}
                          </td>
                          <td style={{ ...cellNowrap, overflow: 'visible' }}>
                            <Select
                              value={r.itemStatus != null ? String(r.itemStatus) : ''}
                              onValueChange={async (v) => {
                                try {
                                  await enquiryService.patchItemStatus(r.enquiryId, r.enquiryItemId, {
                                    status: Number(v),
                                  });
                                  addToast('success', 'Status updated');
                                  void fetchList();
                                } catch {
                                  addToast('error', 'Failed');
                                }
                              }}
                              disabled={!canChangeItemStatus}
                              className={`h-[28px] text-[11px] ${
                                Number(r.itemStatus) === 12
                                  ? 'job-section-status-select--delivered'
                                  : ''
                              }`}
                              options={statusOptions}
                            />
                          </td>
                          <td style={{ ...cellNowrap, overflow: 'visible' }}>
                            <Select
                              value={r.lotStatus || 'Lot Not Received'}
                              onValueChange={async (v) => {
                                try {
                                  await enquiryService.patchItemLotStatus(r.enquiryId, r.enquiryItemId, {
                                    lotStatus: v,
                                  });
                                  addToast('success', 'Lot status updated');
                                  void fetchList();
                                } catch {
                                  addToast('error', 'Failed');
                                }
                              }}
                              disabled={!canUpdateEnquiry}
                              className={`lot-status-select ${getLotStatusBadgeClass(r.lotStatus || 'Lot Not Received')}`}
                              options={LOT_ROW_OPTIONS}
                            />
                          </td>
                          <td style={{ ...cellNowrap, textAlign: 'right', fontWeight: 600 }}>
                            {r.quantity != null ? `${r.quantity}` : '—'}
                          </td>
                          <td style={cellNowrap}>{r.fabricName || '—'}</td>
                          <td style={cellNowrap}>{r.colorName || '—'}</td>
                          {!selectedBatchItem && (
                            <td style={cellNowrap}>{routeLine(r.processRouteIds ?? [], processRoutes)}</td>
                          )}
                          {!selectedBatchItem && (
                            <td style={cellNowrap}>{routeLine(r.finishRouteIds ?? [], finishRoutes)}</td>
                          )}
                          <td style={{ ...cellNowrap, fontWeight: 700 }}>
                            {formatCurrency(r.confirmedRate ?? r.calculatedRate)}
                          </td>
                          <td>
                            <div className="action-btns">
                              <button
                                type="button"
                                className="action-btn"
                                title="Batch Splits"
                                onClick={() => setSelectedBatchItem(r)}
                              >
                                <Layers size={16} />
                              </button>
                              <button
                                type="button"
                                className="action-btn"
                                title="Preview"
                                onClick={() => handleViewQuotation(r)}
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                type="button"
                                className="action-btn"
                                title="Batch History"
                                onClick={() => void openBatchHistory(r)}
                              >
                                <History size={16} />
                              </button>
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                  </table>
                </div>
              </div>
            )}

            {totalPages > 1 && (
              <div className="table-pagination">
                <span className="table-pagination-info">Page {page + 1} of {totalPages}</span>
                <div className="table-pagination-btns">
                  <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                    <ChevronLeft size={14} />
                  </button>
                  <button type="button" disabled={page >= totalPages - 1} onClick={() => setPage((p) => p + 1)}>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {/* Batch Panel */}
          {selectedBatchItem && (
            <BatchManagementPanel
              onClose={() => setSelectedBatchItem(null)}
              enquiryItemId={selectedBatchItem.enquiryItemId}
              totalQuantity={selectedBatchItem.quantity || 0}
              jobId={`ENQ${10000 + selectedBatchItem.enquiryId}-${selectedBatchItem.lineNo || '1'}`}
            />
          )}
        </div>
      </div>

      <Modal
        isOpen={!!batchHistoryRow}
        onClose={() => { setBatchHistoryRow(null); setBatches([]); }}
        title={batchHistoryRow ? `Batch history · ENQ${10000 + batchHistoryRow.enquiryId}-${batchHistoryRow.lineNo ?? '—'}` : ''}
        subtitle="Production batches for this line"
        width="880px"
        icon={<History size={22} style={{ color: 'var(--color-primary)' }} />}
      >
        {historyLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="batch-history-erp">
            <div className="batch-history-erp__toolbar">
              <span style={{ fontSize: 12, fontWeight: 600, color: '#64748b' }}>
                Open a batch for full production detail, routes, and lot context.
              </span>
            </div>
            <div className="batch-history-erp__table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>Batch ID</th>
                    <th>Qty (KG)</th>
                    <th>Status</th>
                    <th>Remarks</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.length === 0 ? (
                    <tr>
                      <td colSpan={5} className="empty-state">
                        No batches created for this item.
                      </td>
                    </tr>
                  ) : (
                    batches.map((b) => (
                      <tr key={b.id}>
                        <td>
                          <button
                            type="button"
                            className="erp-batch-id-btn"
                            onClick={() => navigate(`/batch-details/${b.batchId}`)}
                            title="View batch detail"
                          >
                            {b.batchId}
                            <Navigation size={14} aria-hidden />
                          </button>
                        </td>
                        <td style={{ fontWeight: 700 }}>{b.quantity} KG</td>
                        <td>
                          <span
                            className={`badge ${
                              ['completed', 'delivered'].includes(
                                String(b.status).toLowerCase(),
                              )
                                ? 'badge-success'
                                : 'badge-info'
                            }`}
                            style={{ fontSize: '10px' }}
                          >
                            {b.status}
                          </span>
                        </td>
                        <td style={{ fontSize: '12px', color: '#64748b', maxWidth: 220, overflow: 'hidden', textOverflow: 'ellipsis' }}>
                          {b.remarks || '—'}
                        </td>
                        <td>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '12px' }}>
                            <Clock size={14} color="var(--color-primary)" aria-hidden />
                            {formatDateTime(b.createdAt)}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
            <div className="erp-batch-footer">
              <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                Total allocated
              </span>
              <span style={{ fontSize: 17, fontWeight: 800, color: 'var(--color-primary)' }}>
                {batches.reduce((sum, b) => sum + Number(b.quantity), 0).toFixed(2)} KG
              </span>
            </div>
          </div>
        )}
      </Modal>

      <QuotationRecipePreviewModal
        order={previewOrder}
        onClose={() => setPreviewOrder(null)}
        customers={customers}
        colors={colors}
        processRoutes={processRoutes}
        finishRoutes={finishRoutes}
        addToast={addToast}
      />
    </>
  );
}
