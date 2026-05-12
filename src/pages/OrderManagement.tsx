import { useEffect, useState, useMemo, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { customerService, colorService, mlrService, orderService, fabricService, processRouteService, finishRouteService } from '../services/api';
import type { CustomerMaster, ColorMaster, MlrMaster, Order, FabricMaster, ProcessRoute, FinishRoute } from '../types/types';
import { Eye, Plus, Trash2, Pencil, ClipboardList, Banknote, Clock, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Select } from "../components/ui/select";
import QuotationRecipePreviewModal from '../components/QuotationRecipePreviewModal';
import {
  colorNamesForOrder,
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
  orderColorIds,
} from '../utils/orderQuotationExport';

type ModalMode = 'closed' | 'create' | 'view' | 'edit';

function numFromApi(v: unknown): number {
  if (v === null || v === undefined || v === '') return 0;
  if (typeof v === 'number' && !Number.isNaN(v)) return v;
  const n = Number(v);
  return Number.isNaN(n) ? 0 : n;
}

export default function OrderManagement() {
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [mlrs, setMlrs] = useState<MlrMaster[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);
  const [fabrics, setFabrics] = useState<FabricMaster[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);
  
  const [page, setPage] = useState(0);
  const [totalCount, setTotalCount] = useState(0);
  const PAGE_SIZE = 8;

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('closed');
  const [editingOrderId, setEditingOrderId] = useState<number | undefined>();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColorIds, setSelectedColorIds] = useState<number[]>([]);
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Orders', 'create');
  const canUpdate = hasPermission('Orders', 'update');
  const canDelete = hasPermission('Orders', 'delete');
  const canRead = hasPermission('Orders', 'read');
  
  // Quotation Modal Logic
  const [quoModalOpen, setQuoModalOpen] = useState(false);
  const [quoCustomerId, setQuoCustomerId] = useState<number | null>(null);
  const [previewingQuo, setPreviewingQuo] = useState<Order | null>(null);
  const [quotations, setQuotations] = useState<Order[]>([]);

  const [form, setForm] = useState<Partial<Order>>({
    customerId: undefined,
    orderNo: '',
    mlrId: undefined,
    fabricType: '',
    custDcNo: '',
    quantity: 0,
    weight: 0,
  });

  const mlrsMatchingColors = useMemo(() => {
    if (selectedColorIds.length === 0) return [];
    return mlrs.filter(
      (m) =>
        m.colorMasterId != null && selectedColorIds.includes(Number(m.colorMasterId)),
    );
  }, [mlrs, selectedColorIds]);
  
  useEffect(() => {
    if (quoCustomerId) {
      orderService.getAll({
        where: { customerId: quoCustomerId, orderType: 'QUOTATION' },
        include: [
          { relation: 'customer' },
          { relation: 'mlrMaster', scope: { include: [{ relation: 'colorMaster' }] } }
        ],
        order: ['createdAt DESC']
      }).then(setQuotations).catch(console.error);
    } else {
      setQuotations([]);
    }
  }, [quoCustomerId]);

  const formatCurrency = (amount?: number) => {
    return new Intl.NumberFormat('en-IN', {
      style: 'currency',
      currency: 'INR',
    }).format(amount || 0);
  };

  const formatDateTime = (dateVal?: string | Date | number) => {
    if (!dateVal) return '—';
    
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '—';

      // FIX: The pg driver reads TIMESTAMP WITHOUT TIMEZONE as local IST time,
      // subtracting 5:30h when converting to UTC. Add 5:30h to recover real UTC,
      // then toLocaleString converts real UTC → IST.
      const corrected = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));

      return corrected.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata'
      });
    } catch (e) {
      return '—';
    }
  };

  const formatDate = (dateStr?: string) => {
    if (!dateStr) return '—';
    return new Date(dateStr).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });
  };


  const clearFormFields = () => {
    setForm({
      customerId: undefined,
      orderNo: '',
      fabricType: '',
      custDcNo: '',
      quantity: 0,
      weight: 0,
    });
    setSelectedColorIds([]);
    setEditingOrderId(undefined);
  };

  const closeModal = () => {
    setModalMode('closed');
    clearFormFields();
  };

  const getNextOrderNo = () => {
    if (orders.length === 0) return 'ORD10001';

    const ordNums = orders
      .map((o) => {
        const match = o.orderNo?.match(/ORD(\d+)/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((n): n is number => n !== null);

    if (ordNums.length === 0) return 'ORD10001';

    const maxNum = Math.max(...ordNums);
    return `ORD${(maxNum + 1).toString().padStart(5, '0')}`;
  };

  const getNextDcNo = () => {
    if (orders.length === 0) return 'DC10001';

    const dcNums = orders
      .map((o) => {
        const match = o.custDcNo?.match(/DC(\d+)/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((n): n is number => n !== null);

    if (dcNums.length === 0) return 'DC10001';

    const maxNum = Math.max(...dcNums);
    return `DC${(maxNum + 1).toString().padStart(5, '0')}`;
  };

  const handleOpenCreateModal = () => {
    clearFormFields();
    setForm((prev) => ({
      ...prev,
      orderNo: getNextOrderNo(),
      custDcNo: getNextDcNo(),
    }));
    setModalMode('create');
  };

  const populateFormFromOrder = (order: Order) => {
    setForm({
      customerId: order.customerId,
      orderNo: order.orderNo,
      fabricType: order.fabricType,
      custDcNo: order.custDcNo,
      quantity: numFromApi(order.quantity),
      weight: numFromApi(order.weight),
    });
    setSelectedColorIds(orderColorIds(order));
  };

  const handleViewOrder = (order: Order) => {
    populateFormFromOrder(order);
    setEditingOrderId(undefined);
    setModalMode('view');
  };

  const handleEditOrder = (order: Order) => {
    populateFormFromOrder(order);
    setEditingOrderId(order.id);
    setModalMode('edit');
  };

  const toggleColorSelection = (colorMasterId: number) => {
    setSelectedColorIds((prev) =>
      prev.includes(colorMasterId)
        ? prev.filter((id) => id !== colorMasterId)
        : [...prev, colorMasterId],
    );
  };

  const loadData = () => {
    Promise.all([
      customerService.getAll(),
      colorService.getAll(),
      mlrService.getAll(),
      fabricService.getAll(),
      processRouteService.getAll(),
      finishRouteService.getAll(),
    ])
      .then(([custs, cols, ms, fabs, prs, frs]) => {
        setCustomers(custs.filter((c) => c.customerId != null));
        setColors(cols.filter((c) => c.colorMasterId != null));
        setMlrs(ms);
        setFabrics(fabs);
        setProcessRoutes(prs);
        setFinishRoutes(frs);
      })
      .catch((err) => {
        console.error('Error loading static data:', err);
        addToast('error', 'Failed to load data from server');
      });
  };

  const fetchOrders = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause: any = { orderType: { neq: 'QUOTATION' } };
      
      if (searchQuery) {
        whereClause.orderNo = { ilike: `%${searchQuery}%` };
      }

      const filter = {
        where: whereClause,
        limit: PAGE_SIZE,
        skip: page * PAGE_SIZE,
        include: [
          { relation: 'customer' },
          {
            relation: 'mlrMaster',
            scope: { include: [{ relation: 'colorMaster' }] },
          },
        ],
        order: ['createdAt DESC'],
      };

      const [data, count] = await Promise.all([
        orderService.getAll(filter),
        orderService.count(whereClause),
      ]);
      setOrders(data);
      setTotalCount(count);
    } catch (err) {
      console.error('Error fetching orders:', err);
      addToast('error', 'Failed to fetch orders');
    } finally {
      setLoading(false);
    }
  }, [page, searchQuery, addToast]);

  useEffect(() => {
    loadData();
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchOrders();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchOrders]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const validateOrderForm = (): boolean => {
    if (!form.customerId || !form.quantity || !form.orderNo) {
      addToast('error', 'Please fill in all required fields');
      return false;
    }
    if (selectedColorIds.length === 0) {
      addToast('error', 'Select at least one color');
      return false;
    }
    return true;
  };

  const handleCreateOrder = async () => {
    if (!validateOrderForm()) return;

    try {
      setSaving(true);
      
      // Destructure to EXPLICITLY remove mlrId if it somehow snuck into form
      const { mlrId, ...cleanForm } = form as any;
      
      await orderService.create({
        ...cleanForm,
        colorMasterIds: selectedColorIds,
      } as Order);
      addToast('success', 'Order created successfully');
      closeModal();
      fetchOrders();
    } catch (err) {
      console.error('Error creating order:', err);
      addToast('error', 'Failed to create order');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveEdit = async () => {
    if (!editingOrderId) return;
    if (!validateOrderForm()) return;

    try {
      setSaving(true);
      await orderService.patch(editingOrderId, {
        customerId: form.customerId,
        fabricType: form.fabricType,
        quantity: form.quantity,
        weight: form.weight,
        colorMasterIds: selectedColorIds,
      });
      addToast('success', 'Order updated successfully');
      closeModal();
      fetchOrders();
    } catch (err) {
      console.error('Error updating order:', err);
      addToast('error', 'Failed to update order');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteOrder = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this order?')) return;
    try {
      setLoading(true);
      await orderService.delete(id);
      addToast('success', 'Order deleted');
      fetchOrders();
    } catch (err) {
      addToast('error', 'Failed to delete order');
      setLoading(false);
    }
  };

  const exportOrderToExcel = (order: Order) =>
    exportOrderQuotationToExcel(order, customers, colors, addToast);

  const exportOrderToPdf = (order: Order) =>
    exportOrderQuotationToPdf(order, customers, colors, addToast);


  const selectedCustomer = customers.find((c) => c.customerId === form.customerId);
  const selectedMlr = mlrs.find((m) => m.id === form.mlrId);
  const isReadOnly = modalMode === 'view';

  const modalTitle =
    modalMode === 'view'
      ? 'Order Details'
      : modalMode === 'edit'
        ? 'Edit Order'
        : 'Initialize New Order';

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Orders' }, { label: 'Order Management', active: true }]}
        searchPlaceholder="Filter orders..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <ClipboardList size={14} /> {orders.length} Orders
            </span>
            {canCreate && (
              <button type="button" className="btn btn-primary" onClick={handleOpenCreateModal}>
                <Plus size={18} /> Create New Order
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className={modalMode !== 'closed' ? "page-grid" : ""} style={modalMode !== 'closed' ? { gridTemplateColumns: '1fr 450px' } : {}}>
          <div className="table-container">
              <div className="table-header">
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>
                    Active Production Queue
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {searchQuery
                      ? `Showing ${orders.length} results`
                      : `Total ${totalCount} orders found`}
                  </span>
                </div>
              </div>

              {loading && orders.length === 0 ? (
                <LoadingSpinner />
              ) : (
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Order No</th>
                      <th>Type</th>
                      <th>Customer</th>
                      <th>Color</th>
                      <th>Quantity (KG)</th>
                      <th>Fabric</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {orders.length === 0 ? (
                      <tr>
                        <td colSpan={7} className="empty-state">
                          <p>
                            {searchQuery
                              ? 'No orders match your search.'
                              : 'No orders found. Create your first order above.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      orders.map((o) => (
                        <tr key={o.id} className={editingOrderId === o.id || (modalMode === 'view' && form.orderNo === o.orderNo) ? "active-row" : ""}>
                          <td style={{ fontWeight: 600 }}>
                            <div style={{ display: 'flex', flexDirection: 'column' }}>
                              <span>{o.orderNo}</span>
                              <span style={{ fontSize: '10px', color: 'var(--color-text-muted)', fontWeight: 400 }}>
                                {formatDateTime(o.createdAt)}
                              </span>
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${o.orderType === 'QUOTATION' ? 'badge-warning' : 'badge-success'}`}>
                              {o.orderType === 'QUOTATION' ? 'Quotation' : 'Order'}
                            </span>
                          </td>
                          <td>{o.customer?.customerName}</td>
                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {colorNamesForOrder(o, colors)}
                            </div>
                          </td>
                          <td style={{ fontWeight: 700 }}>{numFromApi(o.quantity)} kg</td>
                          <td>{o.fabricType}</td>
                          <td>
                            <div className="action-btns">
                              {canRead && (
                                <button
                                  className="action-btn"
                                  style={{ color: 'var(--color-warning)' }}
                                  title="Customer Quotations"
                                  onClick={() => {
                                    setQuoCustomerId(o.customerId);
                                    setQuoModalOpen(true);
                                  }}
                                >
                                  <Banknote color="#16a34a" size={24} /> 
                                </button>
                              )}
                              {canRead && (
                                <button
                                  className="action-btn"
                                  title="View details"
                                  onClick={() => handleViewOrder(o)}
                                >
                                  <Eye size={16} />
                                </button>
                              )}
                              {canUpdate && (
                                <button
                                  className="action-btn"
                                  title="Edit"
                                  onClick={() => handleEditOrder(o)}
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                              {canDelete && (
                                <button
                                  className="action-btn danger"
                                  title="Delete"
                                  onClick={() => o.id && handleDeleteOrder(o.id)}
                                >
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}

              {Math.ceil(totalCount / PAGE_SIZE) > 1 && (
                <div className="table-pagination">
                  <span className="table-pagination-info">
                    Page {page + 1} of {Math.ceil(totalCount / PAGE_SIZE)}
                  </span>
                  <div className="table-pagination-btns">
                    <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                      <ChevronLeft size={14} />
                    </button>
                    <button disabled={page >= Math.ceil(totalCount / PAGE_SIZE) - 1} onClick={() => setPage(page + 1)}>
                      <ChevronRight size={14} />
                    </button>
                  </div>
                </div>
              )}
          </div>
          
          {/* Create/Edit/View Panel */}
          {modalMode !== 'closed' && (
            <div className="card" style={{ position: 'sticky', top: '24px', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', padding: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                <div>
                  <h3 style={{ fontSize: '20px', fontWeight: 800 }}>
                    {modalTitle}
                  </h3>
                  <span className="text-muted" style={{ fontSize: '12px' }}>
                    Production Parameters
                  </span>
                </div>
                <button className="action-btn" onClick={closeModal}><X size={20} /></button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Customer</label>
                    <Select
                      value={form.customerId ? String(form.customerId) : ""}
                      onValueChange={(val) => setForm({ ...form, customerId: Number(val) })}
                      disabled={isReadOnly}
                      placeholder="Select Customer"
                      options={customers.map((c) => ({ value: String(c.customerId), label: c.customerName }))}
                    />


                  </div>
                  <div className="form-group">
                    <label className="form-label">Order Number</label>
                    <input
                      className="form-input"
                      placeholder="ORD10001"
                      value={form.orderNo}
                      readOnly
                      title="Auto-generated"
                      style={{ backgroundColor: '#f8fafc', cursor: 'not-allowed' }}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Colors (select one or more)</label>
                  <div
                    style={{
                      border: '1px solid var(--color-border)',
                      borderRadius: '8px',
                      padding: '10px 12px',
                      maxHeight: '160px',
                      overflowY: 'auto',
                      background: 'var(--color-bg-white)',
                    }}
                  >
                    {colors.length === 0 ? (
                      <span style={{ color: 'var(--color-text-muted)', fontSize: '13px' }}>
                        No colors loaded
                      </span>
                    ) : (
                      colors.map((c) => (
                        <label
                          key={c.colorMasterId}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: '8px',
                            padding: '6px 0',
                            cursor: isReadOnly ? 'default' : 'pointer',
                            fontSize: '14px',
                          }}
                        >
                          <input
                            type="checkbox"
                            checked={
                              c.colorMasterId != null &&
                              selectedColorIds.includes(Number(c.colorMasterId))
                            }
                            onChange={() =>
                              c.colorMasterId != null &&
                              toggleColorSelection(Number(c.colorMasterId))
                            }
                            disabled={isReadOnly}
                          />
                          <span>{c.colorName}</span>
                        </label>
                      ))
                    )}
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Order Qty</label>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <input
                        className="form-input"
                        type="number"
                        placeholder="0.00"
                        style={{ borderRadius: '8px 0 0 8px' }}
                        value={form.quantity || ''}
                        onChange={(e) =>
                          setForm({ ...form, quantity: Number(e.target.value) })
                        }
                        disabled={isReadOnly}
                      />
                      <span style={{ padding: '10px', background: 'var(--color-border)', borderRadius: '0 8px 8px 0', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                        KG
                      </span>
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Loading Wt</label>
                    <div style={{ display: 'flex', alignItems: 'center' }}>
                      <input
                        className="form-input"
                        type="number"
                        placeholder="0.00"
                        style={{ borderRadius: '8px 0 0 8px' }}
                        value={form.weight || ''}
                        onChange={(e) =>
                          setForm({ ...form, weight: Number(e.target.value) })
                        }
                        disabled={isReadOnly}
                      />
                      <span style={{ padding: '10px', background: 'var(--color-border)', borderRadius: '0 8px 8px 0', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-muted)' }}>
                        KG
                      </span>
                    </div>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Fabric Type</label>
                    <Select
                      value={form.fabricType || ""}
                      onValueChange={(val) => setForm({ ...form, fabricType: String(val) })}

                      disabled={isReadOnly}
                      placeholder="Select Fabric"
                      options={fabrics.map((f) => ({ value: f.fabricName, label: f.fabricName }))}
                    />


                  </div>
                  <div className="form-group">
                    <label className="form-label">Customer DC No.</label>
                    <input
                      className="form-input"
                      placeholder="DC10001"
                      value={form.custDcNo}
                      readOnly
                      title="Auto-generated"
                      style={{ backgroundColor: '#f8fafc', cursor: 'not-allowed' }}
                    />
                  </div>
                </div>
              </div>

              {/* Summary Preview built right into the side panel */}
              <div className="rc-cost-summary" style={{ marginTop: '24px', background: 'var(--color-bg-white)', border: '1px solid var(--color-border)' }}>
                <div className="rc-cost-header">
                  <h3 style={{ fontSize: '14px', fontWeight: 700 }}>Summary Preview</h3>
                </div>
                <div className="rc-cost-body" style={{ fontSize: '13px' }}>
                  <div className="rc-cost-row">
                    <span className="rc-cost-label">Customer</span>
                    <strong>{selectedCustomer?.customerName || '—'}</strong>
                  </div>
                  <div className="rc-cost-row">
                    <span className="rc-cost-label">Order No</span>
                    <strong>{form.orderNo || '—'}</strong>
                  </div>
                  <div className="rc-cost-row">
                    <span className="rc-cost-label">Fabric</span>
                    <strong>{form.fabricType || '—'}</strong>
                  </div>
                  <div className="rc-cost-row">
                    <span className="rc-cost-label">Colors</span>
                    <div style={{ textAlign: 'right' }}>
                      <strong>
                        {selectedColorIds.length
                          ? selectedColorIds
                              .map((id) => colors.find((c) => c.colorMasterId === id)?.colorName)
                              .filter(Boolean)
                              .join(', ')
                          : '—'}
                      </strong>
                    </div>
                  </div>
                  <div className="rc-cost-row">
                    <span className="rc-cost-label">DC No</span>
                    <strong>{form.custDcNo || '—'}</strong>
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={closeModal}>
                  {modalMode === 'view' ? 'Close' : 'Cancel'}
                </button>
                {modalMode === 'create' && (
                  <button className="btn btn-primary btn-full" onClick={handleCreateOrder} disabled={saving}>
                    Confirm Order
                  </button>
                )}
                {modalMode === 'edit' && (
                  <button className="btn btn-primary btn-full" onClick={handleSaveEdit} disabled={saving}>
                    Save Changes
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>


      
      {/* Customer Quotation Modal */}
      <Modal
        isOpen={quoModalOpen}
        onClose={() => {
          setQuoModalOpen(false);
          setQuoCustomerId(null);
        }}
        title={`Quotations: ${customers.find(c => c.customerId === quoCustomerId)?.customerName || 'Customer'}`}
        width="800px"
      >
        <div className="table-container" style={{ maxHeight: '450px', overflowY: 'auto' }}>
          <table className="data-table">
            <thead>
              <tr>
                <th>Quo No</th>
                <th>Date</th>
                <th>RC No</th>
                <th>Colors</th>
                <th>Quoted Price</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {quotations.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">No quotations found.</td>
                </tr>
              ) : (
                quotations.map((q) => (
                  <tr key={q.id}>
                    <td style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{q.orderNo || '—'}</td>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <Clock size={14} color="var(--color-primary)" />
                        {formatDate(q.createdAt)}
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>{q.mlrMaster?.mlrCode || 'RC-??'}</td>
                    <td>{colorNamesForOrder(q, colors)}</td>
                    <td style={{ fontWeight: 800, color: 'var(--color-success)' }}>
                      {formatCurrency(q.totalCost)}
                    </td>
                    <td>
                      <div className="action-btns">
                        <button
                          className="action-btn"
                          title="Preview Recipe"
                          onClick={() => setPreviewingQuo(q)}
                        >
                          <Eye size={16} />
                        </button>

                        <button
                          className="action-btn danger"
                          onClick={() => q.id && handleDeleteOrder(q.id)}
                        >
                          <Trash2 size={16} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Modal>

      <QuotationRecipePreviewModal
        order={previewingQuo}
        onClose={() => setPreviewingQuo(null)}
        customers={customers}
        colors={colors}
        processRoutes={processRoutes}
        finishRoutes={finishRoutes}
        addToast={addToast}
      />
    </>
  );
}
