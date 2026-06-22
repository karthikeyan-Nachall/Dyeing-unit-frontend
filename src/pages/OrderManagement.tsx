import { useCallback, useEffect, useMemo, useState, type CSSProperties } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import QuotationRecipePreviewModal from '../components/QuotationRecipePreviewModal';
import LotInwardModal from '../components/LotInwardModal';
import EnquiryLineFilterBar from '../components/EnquiryLineFilterBar';
import { useToast } from '../components/Toast';
import { Select } from '../components/ui/select';
import {
  colorService,
  customerService,
  enquiryService,
  finishRouteService,
  labCardService,
  orderService,
  processRouteService,
} from '../services/api';
import type {
  ColorMaster,
  CustomerMaster,
  Enquiry,
  FinishRoute,
  LabCard,
  Order,
  ProcessRoute,
} from '../types/types';
import { labCardStatusBadgeClass } from '../types/types';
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
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PAGE_SIZE = 12;

const ORDER_INCLUDE = [
  { relation: 'customer' },
  { relation: 'mlrMaster', scope: { include: [{ relation: 'colorMaster' }] } },
  {
    relation: 'enquiryItem',
    scope: { include: [{ relation: 'fabric' }, { relation: 'color' }] },
  },
] as const;

const LOT_ROW_OPTIONS = [
  { value: 'Lot Not Received', label: 'Lot Not Received' },
  { value: 'Lot In', label: 'Lot In' },
  { value: 'Lot Out', label: 'Lot Out' },
];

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
    case 'Lot In':
      return 'badge-success';
    case 'Lot Out':
      return 'badge-warning';
    case 'Lot Not Received':
      return 'badge-error';
    default:
      return 'badge-info';
  }
}

function routeLine(ids: number[] | undefined, routes: Array<ProcessRoute | FinishRoute>): string {
  if (!ids?.length) return '—';
  const names = ids
    .map((id) => routes.find((x) => Number(x.routeId) === Number(id))?.routeName ?? null)
    .filter(Boolean) as string[];
  return names.length ? names.join(' → ') : '—';
}

function companyNameForOrder(order: Order, customers: CustomerMaster[]): string {
  if (order.customer?.customerName) return order.customer.customerName;
  const c = customers.find((x) => x.customerId === order.customerId);
  return c?.customerName ?? '—';
}

export default function OrderManagement() {
  const { addToast } = useToast();
  const { hasPermission } = useAuth();
  const canRead = hasPermission('Orders', 'read');
  const canUpdateEnquiry = hasPermission('Enquiry', 'update');

  const [orders, setOrders] = useState<Order[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [searchApplied, setSearchApplied] = useState('');
  const [loading, setLoading] = useState(false);

  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);
  const [labCardsById, setLabCardsById] = useState<Record<number, LabCard>>({});

  const [previewOrder, setPreviewOrder] = useState<Order | null>(null);
  const [lotInPending, setLotInPending] = useState<{ enquiryId: number; itemId: number } | null>(
    null,
  );
  const [lotInSaving, setLotInSaving] = useState(false);

  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(true);
  const [filterEnquiryId, setFilterEnquiryId] = useState(0);

  const submitLotInward = async (inwardDcNumber: string, inwardWeight: number) => {
    if (!lotInPending) return;
    setLotInSaving(true);
    try {
      await enquiryService.patchItemLotStatus(lotInPending.enquiryId, lotInPending.itemId, {
        lotStatus: 'Lot In',
        inwardDcNumber,
        inwardWeight,
      });
      addToast('success', 'Lot In recorded with inward DC');
      setLotInPending(null);
      void fetchOrders();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to save lot inward details'));
    } finally {
      setLotInSaving(false);
    }
  };

  const handleLotStatusChange = async (o: Order, newStatus: string) => {
    if (!o.enquiryId || !o.enquiryItem?.id) return;
    if (newStatus === 'Lot In') {
      setLotInPending({ enquiryId: o.enquiryId, itemId: o.enquiryItem.id });
      return;
    }
    try {
      await enquiryService.patchItemLotStatus(o.enquiryId, o.enquiryItem.id, {
        lotStatus: newStatus,
      });
      addToast('success', 'Lot status updated');
      void fetchOrders();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to update lot status'));
    }
  };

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
  }, []);

  const fetchOrders = useCallback(async () => {
    if (!canRead) return;
    setLoading(true);
    try {
      const where: Record<string, unknown> = {
        and: [
          { orderType: { neq: 'QUOTATION' } },
          { enquiryItemId: { neq: null } },
        ],
      };

      if (filterEnquiryId) {
        (where.and as object[]).push({ enquiryId: filterEnquiryId });
      }

      if (searchApplied.trim()) {
        const q = searchApplied.trim();
        where.and = [
          ...(where.and as object[]),
          {
            or: [
              { orderNo: { ilike: `%${q}%` } },
              { custDcNo: { ilike: `%${q}%` } },
              { purchaseOrderNumber: { ilike: `%${q}%` } },
              { fabricType: { ilike: `%${q}%` } },
            ],
          },
        ];
      }

      const [data, count] = await Promise.all([
        orderService.getAll({
          where,
          include: [...ORDER_INCLUDE],
          order: ['createdAt DESC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
        }),
        orderService.count(where),
      ]);

      setOrders(data);
      setTotalCount(count);

      const labIds = [...new Set(data.map((o) => o.labCardId).filter(Boolean))] as number[];
      if (labIds.length) {
        const cards = await Promise.all(
          labIds.map((id) => labCardService.getById(id).catch(() => null)),
        );
        const map: Record<number, LabCard> = {};
        cards.forEach((c) => {
          if (c?.id != null) map[c.id] = c;
        });
        setLabCardsById(map);
      } else {
        setLabCardsById({});
      }
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to load orders'));
    } finally {
      setLoading(false);
    }
  }, [addToast, canRead, page, searchApplied, filterEnquiryId]);

  useEffect(() => {
    void fetchOrders();
  }, [fetchOrders]);

  useEffect(() => {
    setPage(0);
  }, [searchApplied, filterEnquiryId]);

  if (!canRead) {
    return (
      <div className="page-content center-flex">
        <ClipboardList size={40} className="text-muted mb-3" />
        <p>You do not have permission to view orders.</p>
      </div>
    );
  }

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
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
        breadcrumbs={[{ label: 'Orders', active: true }]}
        searchPlaceholder="Search order, DC, PO, fabric…"
        onSearch={(q) => {
          setSearchApplied(q);
          setPage(0);
        }}
        actions={
          <span className="badge badge-processing" style={{ padding: '8px 14px', fontSize: '12px' }}>
            <ClipboardList size={14} /> {totalCount} orders
            </span>
        }
      />

      <div className="page-content job-section-erp">
        <EnquiryLineFilterBar
          mode="enquiry-only"
          enquiries={enquiries}
          loading={loadingEnquiries}
          selectedEnquiryId={filterEnquiryId}
          selectedItemId={0}
          onEnquiryChange={setFilterEnquiryId}
          onItemChange={() => undefined}
          onClear={() => setFilterEnquiryId(0)}
        />

          <div className="table-container">
              <div className="table-header">
                <div>
              <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Production orders</h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                Select an enquiry to view its orders
                  </span>
                </div>
              </div>

              {!filterEnquiryId ? (
                <div className="workflow-info-banner" style={{ margin: 12 }}>
                  Select an enquiry ID above to load orders for that enquiry.
                </div>
              ) : loading && orders.length === 0 ? (
                <LoadingSpinner />
              ) : (
            <div className="erp-table-shell">
              <div className="erp-table-scroll">
              <table
                className="data-table erp-data-table"
                style={{
                  width: '100%',
                  minWidth: 2280,
                  marginBottom: 0,
                  tableLayout: 'fixed',
                  borderCollapse: 'separate',
                  borderSpacing: 0,
                }}
              >
                  <thead>
                    <tr>
                    <th style={{ width: 100 }}>Order No</th>
                    <th style={{ width: 118 }}>Enquiry ID</th>
                    <th style={{ width: 90 }}>DC No</th>
                    <th style={{ width: 90 }}>PO No</th>
                    <th style={{ width: 110 }}>Inward DC</th>
                    <th style={{ width: 200 }}>Company Name</th>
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
                    <th style={{ width: 140 }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.length === 0 ? (
                      <tr>
                      <td colSpan={18} className="empty-state">
                        <p>No orders yet. Use &quot;Convert to order&quot; on an approved quotation.</p>
                        </td>
                      </tr>
                    ) : (
                    orders.map((o) => {
                      const item = o.enquiryItem;
                      const labStatus =
                        o.labCardId != null ? labCardsById[o.labCardId]?.status : null;
                      const enquiryRef =
                        o.enquiryId != null
                          ? `ENQ${10000 + o.enquiryId}-${item?.lineNo ?? '—'}`
                          : '—';

                      return (
                        <tr key={o.id}>
                          <td style={{ ...cellNowrap, fontWeight: 700, color: 'var(--color-primary)' }}>
                            {o.orderNo}
                          </td>
                          <td style={{ ...cellNowrap, fontWeight: 700 }}>{enquiryRef}</td>
                          <td style={cellNowrap}>{o.custDcNo || '—'}</td>
                          <td style={cellNowrap}>{o.purchaseOrderNumber || '—'}</td>
                          <td style={{ ...cellNowrap, fontWeight: 600 }}>
                            {o.inwardDcNumber || '—'}
                          </td>
                          <td style={cellNowrap} title={companyNameForOrder(o, customers)}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                              <Building2 size={14} className="text-slate-400" style={{ flexShrink: 0 }} />
                              <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                {companyNameForOrder(o, customers)}
                              </span>
                            </span>
                          </td>
                          <td style={cellNowrap}>
                            {labStatus ? (
                              <span className={`badge ${labCardStatusBadgeClass(labStatus)}`}>
                                {labStatus}
                              </span>
                            ) : (
                              '—'
                            )}
                          </td>
                          <td
                            style={{ ...cellNowrap, overflow: 'visible' }}
                            onClick={(e) => e.stopPropagation()}
                          >
                            {o.enquiryId != null && item?.id != null ? (
                              <Select
                                value={item.lotStatus || 'Lot Not Received'}
                                onValueChange={(v) => void handleLotStatusChange(o, v)}
                                disabled={!canUpdateEnquiry}
                                className={`lot-status-select ${getLotStatusBadgeClass(item.lotStatus || 'Lot Not Received')}`}
                                options={LOT_ROW_OPTIONS}
                              />
                            ) : (
                              '—'
                            )}
                          </td>
                          <td style={{ ...cellNowrap, textAlign: 'right', fontWeight: 600 }}>
                            {o.quantity ?? o.weight ?? '—'}
                          </td>
                          <td style={cellNowrap} title={item?.fabric?.fabricName ?? o.fabricType ?? undefined}>
                            {item?.fabric?.fabricName ?? o.fabricType ?? '—'}
                          </td>
                          <td style={cellNowrap} title={item?.color?.colorName ?? colorNamesForOrder(o, colors)}>
                            {item?.color?.colorName ?? colorNamesForOrder(o, colors)}
                          </td>
                          <td
                            style={cellNowrap}
                            title={routeLine(o.processRouteIds, processRoutes)}
                          >
                            {routeLine(o.processRouteIds, processRoutes)}
                          </td>
                          <td
                            style={cellNowrap}
                            title={routeLine(o.finishRouteIds, finishRoutes)}
                          >
                            {routeLine(o.finishRouteIds, finishRoutes)}
                          </td>
                          <td style={{ ...cellNowrap, fontWeight: 700 }}>
                            {formatCurrency(o.calculatedRate ?? o.totalCost)}
                          </td>
                          <td style={{ ...cellNowrap, fontWeight: 700, color: 'var(--color-success)' }}>
                            {formatCurrency(o.confirmedRate ?? o.calculatedRate ?? o.totalCost)}
                          </td>
                          <td style={cellNowrap}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Clock size={14} color="var(--color-primary)" />
                              {formatDateTime(o.createdAt)}
                            </div>
                          </td>
                          <td style={cellNowrap}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                              <Clock size={14} color="var(--color-primary)" />
                              {formatDateTime(o.updatedAt)}
                            </div>
                          </td>
                          <td style={{ ...cellNowrap, overflow: 'visible' }}>
                            <div className="action-btns" style={{ flexWrap: 'nowrap' }}>
                                <button
                                type="button"
                                  className="action-btn"
                                title="Preview order"
                                onClick={() => setPreviewOrder(o)}
                                >
                                  <Eye size={16} />
                                </button>
                                <button
                                type="button"
                                  className="action-btn"
                                title="Export PDF"
                                onClick={() =>
                                  void exportOrderQuotationToPdf(o, customers, colors, addToast)
                                }
                              >
                                <FileText size={16} />
                                </button>
                                <button
                                type="button"
                                className="action-btn"
                                title="Export Excel"
                                onClick={() =>
                                  void exportOrderQuotationToExcel(o, customers, colors, addToast)
                                }
                              >
                                <FileSpreadsheet size={16} />
                                </button>
                            </div>
                          </td>
                        </tr>
                      );
                    })
                    )}
                  </tbody>
                </table>
              </div>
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
