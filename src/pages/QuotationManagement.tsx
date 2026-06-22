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
} from '../services/api';
import type { ColorMaster, CustomerMaster, FinishRoute, Order, ProcessRoute, QuotationQueueRow } from '../types/types';
import { ENQUIRY_STATUS, labCardStatusBadgeClass } from '../types/types';
import {
  colorNamesForOrder,
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
} from '../utils/orderQuotationExport';
import { getApiErrorMessage } from '../utils/utils';
import {
  Building2,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Clock,
  Eye,
  FileSpreadsheet,
  FileText,
  History,
  Printer,
  PackageCheck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PAGE_SIZE = 12;

const TAB_STATUSES = [
  { value: 5, label: 'Forwarded to Quotation' },
  { value: 6, label: 'Quotation Sent' },
  { value: 7, label: 'Quotation Approved' },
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

function quotationWorkflowUrl(r: QuotationQueueRow): string {
  const p = new URLSearchParams({
    enquiryId: String(r.enquiryId),
    enquiryItemId: String(r.enquiryItemId),
    quotationWorkflow: '1',
  });
  if (r.quotationOrderId != null) {
    p.set('quotationOrderId', String(r.quotationOrderId));
  }
  return `/quotation-workflow?${p.toString()}`;
}

export default function QuotationManagement() {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const canRead = hasPermission('Orders', 'read');
  const canChangeItemStatus = hasPermission('Enquiry', 'change_status');
  const canUpdateEnquiry = hasPermission('Enquiry', 'update');
  const canUpdateOrders = hasPermission('Orders', 'update');

  const [tabStatus, setTabStatus] = useState<number>(5);
  const [rows, setRows] = useState<QuotationQueueRow[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(0);
  const [searchApplied, setSearchApplied] = useState('');
  const [loading, setLoading] = useState(false);

  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);

  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);

  const [historyRow, setHistoryRow] = useState<QuotationQueueRow | null>(null);
  const [historyVersions, setHistoryVersions] = useState<Order[]>([]);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [convertingItemId, setConvertingItemId] = useState<number | null>(null);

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
      addToast('error', 'Failed to load quotation queue');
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
        addToast('info', 'No quotation saved yet for this item.');
      }
    } catch {
      addToast('error', 'Failed to load quotation preview');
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

  const handleConvertToOrder = async (r: QuotationQueueRow) => {
    if (r.productionOrderId) {
      addToast('info', `Already converted to order ${r.productionOrderNo ?? ''}`.trim());
      return;
    }
    if (!r.quotationOrderId) {
      addToast('error', 'Save a quotation before converting to order');
      return;
    }
    setConvertingItemId(r.enquiryItemId);
    try {
      const created = await orderService.convertFromQuotation(r.enquiryId, r.enquiryItemId);
      addToast(
        'success',
        `Order ${created.orderNo} created (DC: ${created.custDcNo ?? '—'}, PO: ${created.purchaseOrderNumber ?? '—'})`,
      );
      void fetchList();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to convert to order'));
    } finally {
      setConvertingItemId(null);
    }
  };

  const openHistory = async (r: QuotationQueueRow) => {
    setHistoryRow(r);
    setHistoryVersions([]);
    setHistoryLoading(true);
    try {
      const vers = await quotationQueueService.listVersions(r.enquiryItemId);
      setHistoryVersions(vers);
    } catch {
      addToast('error', 'Failed to load version history');
    } finally {
      setHistoryLoading(false);
    }
  };

  if (!canRead) {
    return (
      <div className="page-content center-flex">
        <ClipboardList size={40} className="text-muted mb-3" />
        <p>You do not have permission to view the quotation queue.</p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE));
  const cellNowrap: CSSProperties = {
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis',
    maxWidth: 220,
    verticalAlign: 'middle',
  };

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Orders' }, { label: 'Quotation queue', active: true }]}
        searchPlaceholder="Search company, fabric, color, enquiry…"
        onSearch={(q) => {
          setSearchApplied(q);
          setPage(0);
        }}
        actions={
          <span className="badge badge-processing" style={{ padding: '8px 14px', fontSize: '12px' }}>
            <ClipboardList size={14} /> {total} lines
          </span>
        }
      />

      <div className="page-content">
        <div className="table-container">
          <div className="table-header" style={{ flexWrap: 'wrap', gap: 12 }}>
            <div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Quotation queue</h3>
              <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                One row per enquiry line (same columns as order quotation list)
              </span>
            </div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {TAB_STATUSES.map((t) => (
                <button
                  key={t.value}
                  type="button"
                  className={`btn ${tabStatus === t.value ? 'btn-primary' : 'btn-secondary'}`}
                  style={{ height: 32, fontSize: 12 }}
                  onClick={() => setTabStatus(t.value)}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </div>

          {loading && rows.length === 0 ? (
            <LoadingSpinner />
          ) : (
            <div
              className="enquiry-inner-grid-scroll"
              style={{ maxHeight: 'min(480px, 58vh)', overflowY: 'hidden' }}
            >
              <table
                className="data-table"
                style={{
                  width: '100%',
                  minWidth: 1980,
                  marginBottom: 0,
                  tableLayout: 'fixed',
                  borderCollapse: 'separate',
                  borderSpacing: 0,
                }}
              >
                <thead>
                  <tr>
                    <th style={{ width: 118 }}>Enquiry ID</th>
                    <th style={{ width: 200 }}>Company Name</th>
                    <th style={{ width: 210 }}>Status</th>
                    <th style={{ width: 120 }}>Lab Card</th>
                    <th style={{ width: 130 }}>Lot Status</th>
                    <th style={{ width: 72 }}>Qty</th>
                    <th style={{ width: 160 }}>Fabric</th>
                    <th style={{ width: 140 }}>Color</th>
                    <th style={{ width: 220 }}>Process Route</th>
                    <th style={{ width: 200 }}>Finish Route</th>
                    <th style={{ width: 100 }}>Rate</th>
                    <th style={{ width: 110 }}>Confirmed Rate</th>
                    <th style={{ width: 150 }}>Created At</th>
                    <th style={{ width: 150 }}>Updated At</th>
                    <th style={{ width: tabStatus === 7 ? 260 : 200 }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={15} className="empty-state">
                        <p>No lines in this status.</p>
                      </td>
                    </tr>
                  ) : (
                    rows.map((r) => (
                      <tr key={`${r.enquiryId}-${r.enquiryItemId}`}>
                        <td style={{ ...cellNowrap, fontWeight: 700 }}>
                          ENQ{10000 + r.enquiryId}-{r.lineNo ?? '—'}
                        </td>
                        <td style={cellNowrap} title={r.companyName || undefined}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <Building2 size={14} className="text-slate-400" style={{ flexShrink: 0 }} />
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                              {r.companyName || '—'}
                            </span>
                          </span>
                        </td>
                        <td style={{ ...cellNowrap, overflow: 'visible', }} onClick={(e) => e.stopPropagation()}>
                          <Select
                            value={r.itemStatus != null ? String(r.itemStatus) : ''}
                            onValueChange={async (v) => {
                              try {
                                await enquiryService.patchItemStatus(r.enquiryId, r.enquiryItemId, {
                                  status: Number(v),
                                });
                                addToast('success', 'Line status updated');
                                void fetchList();
                              } catch (err: unknown) {
                                addToast('error', getApiErrorMessage(err, 'Failed to update status'));
                              }
                            }}
                            disabled={!canChangeItemStatus}
                            className="h-[30px] text-[11px] min-w-[200px]"
                            options={statusOptions}
                            
                          />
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
                        <td style={{ ...cellNowrap, overflow: 'visible' }} onClick={(e) => e.stopPropagation()}>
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
                                addToast('error', 'Failed to update lot status');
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
                        <td style={cellNowrap} title={r.fabricName || undefined}>
                          {r.fabricName || '—'}
                        </td>
                        <td style={cellNowrap} title={r.colorName || undefined}>
                          {r.colorName || '—'}
                        </td>
                        <td
                          style={cellNowrap}
                          title={routeLine(r.processRouteIds ?? [], processRoutes)}
                        >
                          {routeLine(r.processRouteIds ?? [], processRoutes)}
                        </td>
                        <td
                          style={cellNowrap}
                          title={routeLine(r.finishRouteIds ?? [], finishRoutes)}
                        >
                          {routeLine(r.finishRouteIds ?? [], finishRoutes)}
                        </td>
                        <td style={{ ...cellNowrap, fontWeight: 700 }}>
                          {formatCurrency(r.calculatedRate)}
                        </td>
                        <td style={{ ...cellNowrap, fontWeight: 700, color: 'var(--color-success)' }}>
                          {formatCurrency(r.confirmedRate ?? r.calculatedRate)}
                        </td>
                        <td style={cellNowrap}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Clock size={14} color="var(--color-primary)" />
                            {formatDateTime(r.lineCreatedAt)}
                          </div>
                        </td>
                        <td style={cellNowrap}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <Clock size={14} color="var(--color-primary)" />
                            {formatDateTime(r.lineUpdatedAt)}
                          </div>
                        </td>
                        <td style={{ ...cellNowrap, overflow: 'visible', maxWidth: 220 }}>
                          <div className="action-btns" style={{ flexWrap: 'nowrap' }}>
                            <button
                              type="button"
                              className="action-btn"
                              title="Open quotation workflow (rate calculator)"
                              onClick={() => navigate(quotationWorkflowUrl(r))}
                            >
                              <ClipboardList size={16} />
                            </button>
                            <button
                              type="button"
                              className="action-btn"
                              title="Preview latest quotation"
                              onClick={() => handleViewQuotation(r)}
                            >
                              <Eye size={16} />
                            </button>
                            {r.quotationOrderId ? (
                              <>
                                <button
                                  type="button"
                                  className="action-btn"
                                  title="Export PDF"
                                  onClick={() => void exportPdfRow(r)}
                                >
                                  <FileText size={16} />
                                </button>
                                <button
                                  type="button"
                                  className="action-btn"
                                  title="Export Excel"
                                  onClick={() => void exportExcelRow(r)}
                                >
                                  <FileSpreadsheet size={16} />
                                </button>
                                <button
                                  type="button"
                                  className="action-btn"
                                  title="Print"
                                  onClick={() => void printRow(r)}
                                >
                                  <Printer size={16} />
                                </button>
                              </>
                            ) : null}
                            <button
                              type="button"
                              className="action-btn"
                              title="Version history"
                              onClick={() => void openHistory(r)}
                            >
                              <History size={16} />
                            </button>
                            {tabStatus === 7 ? (
                              r.productionOrderId ? (
                                <span
                                  className="badge badge-success"
                                  title={`Converted to ${r.productionOrderNo ?? 'order'}`}
                                  style={{ fontSize: 10, padding: '4px 8px', whiteSpace: 'nowrap' }}
                                >
                                  {r.productionOrderNo ?? 'Converted'}
                                </span>
                              ) : (
                                <button
                                  type="button"
                                  className="btn btn-primary"
                                  title="Convert approved quotation to production order"
                                  disabled={!canUpdateOrders || convertingItemId === r.enquiryItemId}
                                  onClick={() => void handleConvertToOrder(r)}
                                  style={{
                                    height: 28,
                                    fontSize: 10,
                                    padding: '0 8px',
                                    whiteSpace: 'nowrap',
                                  }}
                                >
                                  <PackageCheck size={14} style={{ marginRight: 4 }} />
                                  {convertingItemId === r.enquiryItemId ? '…' : 'Convert'}
                                </button>
                              )
                            ) : null}
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          )}

          {totalPages > 1 && (
            <div className="table-pagination">
              <span className="table-pagination-info">
                Page {page + 1} of {totalPages}
              </span>
              <div className="table-pagination-btns">
                <button type="button" disabled={page === 0} onClick={() => setPage((p) => p - 1)}>
                  <ChevronLeft size={14} />
                </button>
                <button
                  type="button"
                  disabled={page >= totalPages - 1}
                  onClick={() => setPage((p) => p + 1)}
                >
                  <ChevronRight size={14} />
                </button>
              </div>
            </div>
          )}
        </div>
      </div>

      <Modal
        isOpen={!!historyRow}
        onClose={() => {
          setHistoryRow(null);
          setHistoryVersions([]);
        }}
        title={historyRow ? `Quotation versions · ENQ${10000 + historyRow.enquiryId}-${historyRow.lineNo ?? '—'}` : ''}
        width="720px"
      >
        {historyLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="table-container" style={{ maxHeight: 400, overflowY: 'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Ver.</th>
                  <th>Quo no</th>
                  <th>Fabric</th>
                  <th>Color</th>
                  <th>Rate</th>
                  <th>Confirmed</th>
                  <th>Created</th>
                  <th>Action</th>
                </tr>
              </thead>
              <tbody>
                {historyVersions.length === 0 ? (
                  <tr>
                    <td colSpan={8} className="empty-state">
                      No saved quotations for this line.
                    </td>
                  </tr>
                ) : (
                  historyVersions.map((v) => (
                    <tr key={v.id}>
                      <td>V{v.quotationVersion ?? 1}</td>
                      <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{v.orderNo}</td>
                      <td>{v.fabricType || '—'}</td>
                      <td title={colorNamesForOrder(v, colors)} style={{ maxWidth: 120, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {colorNamesForOrder(v, colors)}
                      </td>
                      <td>{formatCurrency(v.calculatedRate ?? v.totalCost)}</td>
                      <td style={{ fontWeight: 700, color: 'var(--color-success)' }}>
                        {formatCurrency(v.confirmedRate ?? v.calculatedRate ?? v.totalCost)}
                      </td>
                      <td>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <Clock size={14} color="var(--color-primary)" />
                          {formatDateTime(v.createdAt)}
                        </div>
                      </td>
                      <td>
                         <button
                           type="button"
                           className="action-btn"
                           title="Preview version"
                           onClick={() => setPreviewOrder(v)}
                         >
                           <Eye size={14} />
                         </button>
                       </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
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
