import { useEffect, useState, useMemo } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { customerService, colorService, labService, orderService } from '../services/api';
import type { CustomerMaster, ColorMaster, LabMaster, Order } from '../types/types';
import { Eye, Plus, Trash2, Pencil } from 'lucide-react';

type ModalMode = 'closed' | 'create' | 'view' | 'edit';

function normalizeColorIds(raw: unknown): number[] {
  if (!raw) return [];
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => Number(x)).filter((n) => !Number.isNaN(n));
}

/** Prefer persisted color_master_ids; otherwise infer from included lab → color. */
function orderColorIds(o: Order): number[] {
  const fromField = normalizeColorIds((o as Order).colorMasterIds);
  if (fromField.length) return fromField;
  const single =
    o.labMaster?.colorMaster?.colorMasterId ?? o.labMaster?.colorMasterId;
  return single != null ? [Number(single)] : [];
}

function colorNamesForOrder(o: Order, colorList: ColorMaster[]): string {
  const ids = orderColorIds(o);
  if (!ids.length) return o.labMaster?.colorMaster?.colorName || '—';
  const names = ids
    .map((id) => colorList.find((c) => c.colorMasterId === id)?.colorName)
    .filter(Boolean) as string[];
  return names.length ? names.join(', ') : o.labMaster?.colorMaster?.colorName || '—';
}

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
  const [labs, setLabs] = useState<LabMaster[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('closed');
  const [editingOrderId, setEditingOrderId] = useState<number | undefined>();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColorIds, setSelectedColorIds] = useState<number[]>([]);

  const [form, setForm] = useState<Partial<Order>>({
    customerId: undefined,
    orderNo: '',
    labMasterId: undefined,
    fabricType: '',
    custDcNo: '',
    quantity: 0,
    weight: 0,
  });

  const labsMatchingColors = useMemo(() => {
    if (selectedColorIds.length === 0) return [];
    return labs.filter(
      (l) =>
        l.colorMasterId != null && selectedColorIds.includes(Number(l.colorMasterId)),
    );
  }, [labs, selectedColorIds]);

  const clearFormFields = () => {
    setForm({
      customerId: undefined,
      orderNo: '',
      labMasterId: undefined,
      fabricType: '',
      custDcNo: '',
      quantity: 0,
      weight: 0,
    });
    setSelectedColorIds([]);
    setEditingOrderId(undefined);
  };

  const closeModal = () => {
    setModalOpen(false);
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
    setModalOpen(true);
  };

  const populateFormFromOrder = (order: Order) => {
    setForm({
      customerId: order.customerId,
      orderNo: order.orderNo,
      labMasterId: order.labMasterId,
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
    setModalOpen(true);
  };

  const handleEditOrder = (order: Order) => {
    populateFormFromOrder(order);
    setEditingOrderId(order.id);
    setModalMode('edit');
    setModalOpen(true);
  };

  const toggleColorSelection = (colorMasterId: number) => {
    setSelectedColorIds((prev) =>
      prev.includes(colorMasterId)
        ? prev.filter((id) => id !== colorMasterId)
        : [...prev, colorMasterId],
    );
  };

  /* Clear lab if it no longer matches selected colors (e.g. user unchecked that color). */
  useEffect(() => {
    if (!modalOpen || modalMode === 'closed') return;
    if (!form.labMasterId) return;
    const stillOk = labsMatchingColors.some((l) => l.labMasterId === form.labMasterId);
    if (!stillOk) setForm((f) => ({ ...f, labMasterId: undefined }));
  }, [selectedColorIds, labsMatchingColors, modalOpen, modalMode, form.labMasterId]);

  const loadData = () => {
    setLoading(true);
    const filter = {
      include: [
        { relation: 'customer' },
        {
          relation: 'labMaster',
          scope: { include: [{ relation: 'colorMaster' }] },
        },
      ],
      order: ['createdAt DESC'],
    };

    Promise.all([
      customerService.getAll(),
      colorService.getAll(),
      labService.getAll(),
      orderService.getAll(filter),
    ])
      .then(([custs, cols, lbs, ords]) => {
        setCustomers(custs.filter((c) => c.isActive !== false));
        setColors(cols.filter((c) => c.isActive !== false));
        setLabs(lbs.filter((l) => l.isActive !== false));
        setOrders(ords);
        setLoading(false);
      })
      .catch((err) => {
        console.error('Error loading data:', err);
        addToast('error', 'Failed to load data from server');
        setLoading(false);
      });
  };

  useEffect(() => {
    loadData();
  }, []);

  const validateOrderForm = (): boolean => {
    if (!form.customerId || !form.quantity || !form.orderNo || !form.labMasterId) {
      addToast('error', 'Please fill in all required fields');
      return false;
    }
    if (selectedColorIds.length === 0) {
      addToast('error', 'Select at least one color');
      return false;
    }
    const lab = labs.find((l) => l.labMasterId === form.labMasterId);
    if (
      !lab ||
      lab.colorMasterId == null ||
      !selectedColorIds.includes(Number(lab.colorMasterId))
    ) {
      addToast('error', 'Selected lab must match one of the chosen colors');
      return false;
    }
    return true;
  };

  const handleCreateOrder = async () => {
    if (!validateOrderForm()) return;

    try {
      setSaving(true);
      await orderService.create({
        ...form,
        colorMasterIds: selectedColorIds,
      } as Order);
      addToast('success', 'Order created successfully');
      closeModal();
      loadData();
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
        labMasterId: form.labMasterId,
        fabricType: form.fabricType,
        quantity: form.quantity,
        weight: form.weight,
        colorMasterIds: selectedColorIds,
      });
      addToast('success', 'Order updated successfully');
      closeModal();
      loadData();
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
      loadData();
    } catch (err) {
      addToast('error', 'Failed to delete order');
      setLoading(false);
    }
  };

  const filteredOrders = orders.filter(
    (o) =>
      o.orderNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      o.customer?.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      colorNamesForOrder(o, colors).toLowerCase().includes(searchQuery.toLowerCase()),
  );

  const selectedCustomer = customers.find((c) => c.customerId === form.customerId);
  const selectedLab = labs.find((l) => l.labMasterId === form.labMasterId);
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
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Orders' }, { label: 'Order Management', active: true }]}
        searchPlaceholder="Filter orders..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div
          className="page-header"
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'flex-start',
            marginBottom: '24px',
          }}
        >
          <div>
            <h1 className="page-title">Order Management</h1>
            <p className="page-subtitle">
              Track and manage production cycles and customer batches.
            </p>
          </div>
          <button className="btn btn-primary" onClick={handleOpenCreateModal}>
            <Plus size={18} /> Create New Order
          </button>
        </div>

        <div className="page-grid" style={{ gridTemplateColumns: '1fr' }}>
          <div>
            <div className="table-container">
              <div className="table-header">
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>
                    Active Production Queue
                  </h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {searchQuery
                      ? `Showing ${filteredOrders.length} results for "${searchQuery}"`
                      : `Total ${orders.length} orders found`}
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
                      <th>Customer</th>
                      <th>Color / Lab</th>
                      <th>Quantity (KG)</th>
                      <th>Fabric</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredOrders.length === 0 ? (
                      <tr>
                        <td colSpan={6} className="empty-state">
                          <p>
                            {searchQuery
                              ? 'No orders match your search.'
                              : 'No orders found. Create your first order above.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      filteredOrders.map((o) => (
                        <tr key={o.id}>
                          <td style={{ fontWeight: 600 }}>{o.orderNo}</td>
                          <td>{o.customer?.customerName}</td>
                          <td>
                            <div style={{ fontWeight: 600 }}>
                              {colorNamesForOrder(o, colors)}
                            </div>
                            <div
                              style={{
                                fontSize: '11px',
                                color: 'var(--color-accent)',
                              }}
                            >
                              {o.labMaster?.labCode || o.labMaster?.labName}
                            </div>
                          </td>
                          <td style={{ fontWeight: 700 }}>{numFromApi(o.quantity)} kg</td>
                          <td>{o.fabricType}</td>
                          <td>
                            <div className="action-btns">
                              <button
                                className="action-btn"
                                title="View details"
                                onClick={() => handleViewOrder(o)}
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                className="action-btn"
                                title="Edit order"
                                onClick={() => handleEditOrder(o)}
                              >
                                <Pencil size={16} />
                              </button>
                              <button
                                className="action-btn danger"
                                title="Delete"
                                onClick={() => o.id && handleDeleteOrder(o.id)}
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
              )}
            </div>
          </div>
        </div>
      </div>

      <Modal
        isOpen={modalOpen}
        onClose={closeModal}
        title={modalTitle}
        darkHeader
        width="900px"
        footer={
          <>
            <button className="btn btn-secondary" onClick={closeModal}>
              {modalMode === 'view' ? 'Close' : 'Cancel'}
            </button>
            {modalMode === 'create' && (
              <button
                className="btn btn-primary"
                onClick={handleCreateOrder}
                disabled={saving}
              >
                ✦ Confirm Production Order
              </button>
            )}
            {modalMode === 'edit' && (
              <button
                className="btn btn-primary"
                onClick={handleSaveEdit}
                disabled={saving}
              >
                Save changes
              </button>
            )}
          </>
        }
      >
        <div className="page-grid" style={{ padding: '0', gap: '24px' }}>
          <div style={{ flex: 1 }}>
            <h3
              style={{
                fontSize: '14px',
                fontWeight: 700,
                marginBottom: '16px',
                color: 'var(--color-primary)',
              }}
            >
              Production Parameters
            </h3>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Customer</label>
                <select
                  className="form-select"
                  value={form.customerId || ''}
                  onChange={(e) =>
                    setForm({ ...form, customerId: Number(e.target.value) })
                  }
                  disabled={isReadOnly}
                >
                  <option value="">Select Customer</option>
                  {customers.map((c) => (
                    <option key={c.customerId} value={c.customerId}>
                      {c.customerName}
                    </option>
                  ))}
                </select>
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

            <div className="form-group" style={{ marginBottom: '12px' }}>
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

            <div className="form-row" style={{ marginBottom: '4px' }}>
              <div className="form-group">
                <label className="form-label">Lab No</label>
                <select
                  className="form-select"
                  value={form.labMasterId || ''}
                  onChange={(e) =>
                    setForm({ ...form, labMasterId: Number(e.target.value) })
                  }
                  disabled={selectedColorIds.length === 0 || isReadOnly}
                >
                  <option value="">
                    {selectedColorIds.length ? 'Select lab' : 'Select color(s) first…'}
                  </option>
                  {labsMatchingColors.map((l) => (
                    <option key={l.labMasterId} value={l.labMasterId}>
                      {l.labCode || l.labName}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Order Quantity (KG)</label>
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
                  <span
                    style={{
                      padding: '10px 14px',
                      background: 'var(--color-border)',
                      borderRadius: '0 8px 8px 0',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    KG
                  </span>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Loading Weight (KG)</label>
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
                  <span
                    style={{
                      padding: '10px 14px',
                      background: 'var(--color-border)',
                      borderRadius: '0 8px 8px 0',
                      fontSize: '13px',
                      fontWeight: 600,
                      color: 'var(--color-text-muted)',
                    }}
                  >
                    KG
                  </span>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Fabric Type</label>
                <input
                  className="form-input"
                  placeholder="e.g. Cotton 100%"
                  value={form.fabricType}
                  onChange={(e) => setForm({ ...form, fabricType: e.target.value })}
                  disabled={isReadOnly}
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

          <div style={{ width: '300px' }}>
            <div
              className="rc-cost-summary"
              style={{
                margin: '0',
                background: 'var(--color-bg-white)',
                border: '1px solid var(--color-border)',
              }}
            >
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
                            .map(
                              (id) =>
                                colors.find((c) => c.colorMasterId === id)?.colorName,
                            )
                            .filter(Boolean)
                            .join(', ')
                        : '—'}
                    </strong>
                    {selectedLab && (
                      <div
                        style={{
                          fontSize: '11px',
                          color: 'var(--color-accent)',
                          marginTop: '4px',
                        }}
                      >
                        Lab: {selectedLab.labCode || selectedLab.labName}
                      </div>
                    )}
                  </div>
                </div>
                <div className="rc-cost-row">
                  <span className="rc-cost-label">DC No</span>
                  <strong>{form.custDcNo || '—'}</strong>
                </div>
                <hr className="rc-cost-divider" />
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '12px',
                    marginTop: '8px',
                  }}
                >
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '12px',
                      background: 'var(--color-bg)',
                      borderRadius: '8px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        color: 'var(--color-text-muted)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Quantity
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 800 }}>
                      {form.quantity || '0'}
                    </div>
                  </div>
                  <div
                    style={{
                      textAlign: 'center',
                      padding: '12px',
                      background: 'var(--color-bg)',
                      borderRadius: '8px',
                    }}
                  >
                    <div
                      style={{
                        fontSize: '10px',
                        fontWeight: 600,
                        color: 'var(--color-text-muted)',
                        textTransform: 'uppercase',
                      }}
                    >
                      Loading
                    </div>
                    <div style={{ fontSize: '20px', fontWeight: 800 }}>
                      {form.weight || '0'}
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </Modal>
    </>
  );
}
