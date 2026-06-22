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
import type { ColorMaster, CustomerMaster, Enquiry, FinishRoute, Order, ProcessRoute, QuotationQueueRow } from '../types/types';
import { labCardStatusBadgeClass } from '../types/types';
import {
  colorNamesForOrder,
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
} from '../utils/orderQuotationExport';
import { getApiErrorMessage } from '../utils/utils';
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
import LotInwardModal from '../components/LotInwardModal';
import EnquiryLineFilterBar from '../components/EnquiryLineFilterBar';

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

export default function JobSection({
  embedded = false,
  defaultStatusTab = 10,
}: {
  embedded?: boolean;
  defaultStatusTab?: number;
} = {}) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canRead = hasPermission('Orders', 'read');
  const canUpdateEnquiry = hasPermission('Enquiry', 'update');

  const [tabStatus, setTabStatus] = useState<number>(defaultStatusTab);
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
  const [lotInPending, setLotInPending] = useState<QuotationQueueRow | null>(null);
  const [lotInSaving, setLotInSaving] = useState(false);

  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(true);
  const [filterEnquiryId, setFilterEnquiryId] = useState(0);
  const [filterItemId, setFilterItemId] = useState(0);
  const [filterOrderNo, setFilterOrderNo] = useState('');

  useEffect(() => {
    void enquiryService
      .getAll({
        order: ['id DESC'],
        limit: 200,
        include: [{ relation: 'items', scope: { include: [{ relation: 'fabric' }] } }],
      })
      .then((data) => setEnquiries(Array.isArray(data) ? data : []))
      .catch(() => addToast('error', 'Failed to load enquiries'))
      .finally(() => setLoadingEnquiries(false));

    customerService.getAll().then(setCustomers).catch(() => {});
    colorService.getAll().then(setColors).catch(() => {});
    processRouteService.getAll().then(setProcessRoutes).catch(() => {});
    finishRouteService.getAll().then(setFinishRoutes).catch(() => {});
  }, [addToast]);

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
        enquiryId: filterEnquiryId || undefined,
        enquiryItemId: filterItemId || undefined,
      });
      setRows(data.rows);
      setTotal(data.total);
    } catch {
      addToast('error', 'Failed to load production queue');
    } finally {
      setLoading(false);
    }
  }, [canRead, page, searchApplied, tabStatus, filterEnquiryId, filterItemId, addToast]);

  useEffect(() => {
    setPage(0);
  }, [tabStatus, filterEnquiryId, filterItemId]);

  useEffect(() => {
    void fetchList();
  }, [fetchList]);

  useEffect(() => {
    const t = window.setTimeout(() => {
      setSearchApplied(searchInput.trim());
      setPage(0);
    }, 320);
    return () => window.clearTimeout(t);
  }, [searchInput]);

  const displayRows = useMemo(() => {
    if (!filterOrderNo) return rows;
    return rows.filter((r) => r.productionOrderNo === filterOrderNo);
  }, [rows, filterOrderNo]);

  const orderFilterOptions = useMemo(() => {
    const source = filterItemId
      ? rows.filter((r) => r.enquiryItemId === filterItemId)
      : filterEnquiryId
        ? rows.filter((r) => r.enquiryId === filterEnquiryId)
        : rows;
    const seen = new Set<string>();
    return source
      .map((r) => r.productionOrderNo)
      .filter((no): no is string => Boolean(no) && !seen.has(no) && (seen.add(no), true))
      .map((no) => ({ value: no, label: no }));
  }, [rows, filterEnquiryId, filterItemId]);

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
    if (ord) void exportOrderQuotationToPdf(ord, customers, colors, addToast);
  };

  const exportExcelRow = async (r: QuotationQueueRow) => {
    if (!r.quotationOrderId) {
      addToast('error', 'No quotation to export');
      return;
    }
    const ord = await loadOrderForQuotation(r.quotationOrderId);
    if (ord) exportOrderQuotationToExcel(ord, customers, colors, addToast);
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

  const submitLotInward = async (inwardDcNumber: string, inwardWeight: number) => {
    if (!lotInPending) return;
    setLotInSaving(true);
    try {
      await enquiryService.patchItemLotStatus(
        lotInPending.enquiryId,
        lotInPending.enquiryItemId,
        { lotStatus: 'Lot In', inwardDcNumber, inwardWeight },
      );
      addToast('success', 'Lot In recorded');
      setLotInPending(null);
      void fetchList();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to save inward details'));
    } finally {
      setLotInSaving(false);
    }
  };

  const handleLotStatusChange = async (r: QuotationQueueRow, newStatus: string) => {
    if (newStatus === 'Lot In') {
      setLotInPending(r);
      return;
    }
    try {
      await enquiryService.patchItemLotStatus(r.enquiryId, r.enquiryItemId, {
        lotStatus: newStatus,
      });
      addToast('success', 'Lot status updated');
      void fetchList();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to update lot status'));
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
      {!embedded ? (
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
      ) : (
        <div className="workflow-embedded-tabs">
          {TAB_STATUSES.map((t) => (
            <button
              key={t.value}
              type="button"
              className={`erp-stage-tab ${tabStatus === t.value ? 'is-active' : ''}`}
              onClick={() => setTabStatus(t.value)}
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      <div className={`${embedded ? '' : 'page-content'} job-section-erp`} style={selectedBatchItem ? { height: embedded ? 'auto' : 'calc(100vh - 92px)', overflow: 'hidden', display: 'flex', flexDirection: 'column' } : {}}>
        <EnquiryLineFilterBar
          mode="line-order"
          enquiries={enquiries}
          loading={loadingEnquiries}
          selectedEnquiryId={filterEnquiryId}
          selectedItemId={filterItemId}
          selectedOrderNo={filterOrderNo}
          orderOptions={orderFilterOptions}
          onEnquiryChange={(id) => {
            setFilterEnquiryId(id);
            setFilterItemId(0);
            setFilterOrderNo('');
          }}
          onItemChange={(id) => {
            setFilterItemId(id);
            setFilterOrderNo('');
          }}
          onOrderChange={setFilterOrderNo}
          onClear={() => {
            setFilterEnquiryId(0);
            setFilterItemId(0);
            setFilterOrderNo('');
          }}
        />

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
                      minWidth: selectedBatchItem ? 1600 : 2480,
                    }}
                  >
                  <thead>
                    <tr>
                      <th style={{ width: 90 }}>Order No</th>
                      <th style={{ width: 110 }}>Enquiry ID</th>
                      <th style={{ width: 80 }}>DC No</th>
                      <th style={{ width: 80 }}>PO No</th>
                      <th style={{ width: 160 }}>Company</th>
                      <th style={{ width: 100 }}>Lab Card</th>
                      <th style={{ width: 120 }}>Lot Status</th>
                      <th style={{ width: 70 }}>Qty</th>
                      {!selectedBatchItem && <th style={{ width: 120 }}>Fabric</th>}
                      {!selectedBatchItem && <th style={{ width: 110 }}>Color</th>}
                      {!selectedBatchItem && <th style={{ width: 180 }}>Process Route</th>}
                      {!selectedBatchItem && <th style={{ width: 160 }}>Finish Route</th>}
                      <th style={{ width: 90 }}>Rate</th>
                      <th style={{ width: 140 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {displayRows.length === 0 ? (
                      <tr>
                        <td colSpan={selectedBatchItem ? 10 : 14} className="empty-state">
                          <p>No jobs match the selected filters.</p>
                        </td>
                      </tr>
                    ) : (
                      displayRows.map((r) => (
                        <tr key={`${r.enquiryId}-${r.enquiryItemId}`} className={selectedBatchItem?.enquiryItemId === r.enquiryItemId ? "active-row" : ""}>
                          <td style={{ ...cellNowrap, fontWeight: 700, color: 'var(--color-primary)' }}>
                            {r.productionOrderNo || '—'}
                          </td>
                          <td style={{ ...cellNowrap, fontWeight: 700 }}>
                            ENQ{10000 + r.enquiryId}-{r.lineNo ?? '—'}
                          </td>
                          <td style={cellNowrap}>{r.custDcNo || '—'}</td>
                          <td style={cellNowrap}>{r.purchaseOrderNumber || '—'}</td>
                          <td style={cellNowrap} title={r.companyName || undefined}>
                            {r.companyName || '—'}
                          </td>
                          <td style={cellNowrap}>
                            {r.labCardStatus ? (
                              <span className={`badge ${labCardStatusBadgeClass(r.labCardStatus)}`}>
                                {r.labCardStatus}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ ...cellNowrap, overflow: 'visible' }}>
                            <Select
                              value={r.lotStatus || 'Lot Not Received'}
                              onValueChange={(v) => void handleLotStatusChange(r, v)}
                              disabled={!canUpdateEnquiry}
                              className={`lot-status-select ${getLotStatusBadgeClass(r.lotStatus || 'Lot Not Received')}`}
                              options={LOT_ROW_OPTIONS}
                            />
                          </td>
                          <td style={{ ...cellNowrap, textAlign: 'right', fontWeight: 600 }}>
                            {r.quantity != null ? `${r.quantity}` : '—'}
                          </td>
                          {!selectedBatchItem && (
                            <td style={cellNowrap}>{r.fabricName || '—'}</td>
                          )}
                          {!selectedBatchItem && (
                            <td style={cellNowrap}>{r.colorName || '—'}</td>
                          )}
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
                                title="Batch splits"
                                onClick={() => setSelectedBatchItem(r)}
                              >
                                <Layers size={16} />
                              </button>
                              <button
                                type="button"
                                className="action-btn"
                                title="View quotation"
                                onClick={() => void handleViewQuotation(r)}
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                type="button"
                                className="action-btn"
                                title="Batch history"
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
              jobId={`ENQ${10000 + selectedBatchItem.enquiryId}-${selectedBatchItem.lineNo || '1'}`}
              orderNo={selectedBatchItem.productionOrderNo}
              enquiryRef={`ENQ${10000 + selectedBatchItem.enquiryId}-${selectedBatchItem.lineNo ?? '—'}`}
              inwardDcNumber={selectedBatchItem.inwardDcNumber}
              lotTotalKg={Number(selectedBatchItem.inwardWeight ?? 0)}
              lotRemainingKg={Number(selectedBatchItem.remainingLot ?? 0)}
              fabricName={selectedBatchItem.fabricName}
              onBatchesChanged={() => void fetchList()}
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
                    <th>Delivery DC</th>
                    <th>Qty (KG)</th>
                    <th>Status</th>
                    <th>Remarks</th>
                    <th>Created</th>
                  </tr>
                </thead>
                <tbody>
                  {batches.length === 0 ? (
                    <tr>
                      <td colSpan={6} className="empty-state">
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
                        <td style={{ fontFamily: 'monospace', fontSize: 12 }}>{b.deliveryChallanNo || '—'}</td>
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

      <LotInwardModal
        open={!!lotInPending}
        onClose={() => setLotInPending(null)}
        onSubmit={(dc, wt) => void submitLotInward(dc, wt)}
        saving={lotInSaving}
      />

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
