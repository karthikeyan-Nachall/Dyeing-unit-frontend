import { useEffect, useState } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { customerService, colorService, labService, orderService } from '../services/api';
import type { CustomerMaster, ColorMaster, LabMaster, Order } from '../types/types';
import { Eye, Plus, Trash2 } from 'lucide-react';

export default function OrderManagement() {
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [labs, setLabs] = useState<LabMaster[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [loading, setLoading] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');

  // Local state for UI selection only
  const [selectedColorName, setSelectedColorName] = useState('');
  const [isViewing, setIsViewing] = useState(false);

  const [form, setForm] = useState<Partial<Order>>({
    customerId: undefined,
    orderNo: '',
    labMasterId: undefined,
    fabricType: '',
    custDcNo: '',
    quantity: 0,
    weight: 0,
  });

  const resetForm = () => {
    setForm({
      customerId: undefined,
      orderNo: '',
      labMasterId: undefined,
      fabricType: '',
      custDcNo: '',
      quantity: 0,
      weight: 0,
    });
    setSelectedColorName('');
    setIsViewing(false);
  };

  const getNextOrderNo = () => {
    if (orders.length === 0) return 'ORD10001';

    const ordNums = orders
      .map(o => {
        const match = o.orderNo?.match(/ORD(\d+)/);
        return match ? parseInt(match[1]) : null;
      })
      .filter((n): n is number => n !== null);

    if (ordNums.length === 0) return 'ORD10001';

    const maxNum = Math.max(...ordNums);
    return `ORD${(maxNum + 1).toString().padStart(5, '0')}`;
  };

  const getNextDcNo = () => {
    if (orders.length === 0) return 'DC10001';

    const dcNums = orders
      .map(o => {
        const match = o.custDcNo?.match(/DC(\d+)/);
        return match ? parseInt(match[1]) : null;
      })
      .filter((n): n is number => n !== null);

    if (dcNums.length === 0) return 'DC10001';

    const maxNum = Math.max(...dcNums);
    return `DC${(maxNum + 1).toString().padStart(5, '0')}`;
  };

  const handleOpenCreateModal = () => {
    resetForm();
    setForm(prev => ({
      ...prev,
      orderNo: getNextOrderNo(),
      custDcNo: getNextDcNo()
    }));
    setModalOpen(true);
  };

  const handleViewOrder = (order: Order) => {
    setForm({
      customerId: order.customerId,
      orderNo: order.orderNo,
      labMasterId: order.labMasterId,
      fabricType: order.fabricType,
      custDcNo: order.custDcNo,
      quantity: order.quantity,
      weight: order.weight,
    });
    setSelectedColorName(order.labMaster?.colorMaster?.colorName || '');
    setIsViewing(true);
    setModalOpen(true);
  };

  const loadData = () => {
    setLoading(true);
    const filter = {
      include: [
        { relation: 'customer' },
        {
          relation: 'labMaster',
          scope: { include: [{ relation: 'colorMaster' }] }
        }
      ],
      order: ['createdAt DESC']
    };

    Promise.all([
      customerService.getAll(),
      colorService.getAll(),
      labService.getAll(),
      orderService.getAll(filter)
    ]).then(([custs, cols, lbs, ords]) => {
      setCustomers(custs.filter(c => c.isActive !== false));
      setColors(cols.filter(c => c.isActive !== false));
      setLabs(lbs.filter(l => l.isActive !== false));
      setOrders(ords);
      setLoading(false);
    }).catch((err) => {
      console.error("Error loading data:", err);
      addToast('error', 'Failed to load data from server');
      setLoading(false);
    });
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreateOrder = async () => {
    if (!form.customerId || !form.quantity || !form.orderNo || !form.labMasterId) {
      addToast('error', 'Please fill in all required fields');
      return;
    }

    try {
      setLoading(true);
      await orderService.create(form);
      addToast('success', 'Order created successfully');
      setModalOpen(false);
      resetForm();
      loadData();
    } catch (err) {
      console.error("Error creating order:", err);
      addToast('error', 'Failed to create order');
      setLoading(false);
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

  const filteredOrders = orders.filter((o) =>
    o.orderNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    o.customer?.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    o.labMaster?.colorMaster?.colorName?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const selectedCustomer = customers.find((c) => c.customerId === form.customerId);
  const selectedLab = labs.find((l) => l.labMasterId === form.labMasterId);

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Orders' }, { label: 'Order Management', active: true }]}
        searchPlaceholder="Filter orders..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
          <div>
            <h1 className="page-title">Order Management</h1>
            <p className="page-subtitle">Track and manage production cycles and customer batches.</p>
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
                  <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Active Production Queue</h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {searchQuery ? `Showing ${filteredOrders.length} results for "${searchQuery}"` : `Total ${orders.length} orders found`}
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
                      <tr><td colSpan={6} className="empty-state"><p>{searchQuery ? 'No orders match your search.' : 'No orders found. Create your first order above.'}</p></td></tr>
                    ) : filteredOrders.map((o) => (
                      <tr key={o.id}>
                        <td style={{ fontWeight: 600 }}>{o.orderNo}</td>
                        <td>{o.customer?.customerName}</td>
                        <td>
                          <div style={{ fontWeight: 600 }}>{o.labMaster?.colorMaster?.colorName}</div>
                          <div style={{ fontSize: '11px', color: 'var(--color-accent)' }}>{o.labMaster?.labCode || o.labMaster?.labName}</div>
                        </td>
                        <td style={{ fontWeight: 700 }}>{o.quantity} kg</td>
                        <td>{o.fabricType}</td>
                        <td>
                          <div className="action-btns">
                            <button className="action-btn" title="View details" onClick={() => handleViewOrder(o)}><Eye size={16} /></button>
                            <button className="action-btn danger" title="Delete" onClick={() => o.id && handleDeleteOrder(o.id)}><Trash2 size={16} /></button>
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Create Order Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); resetForm(); }}
        title={isViewing ? "Order Details" : "Initialize New Order"}

        darkHeader
        width="900px"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>{isViewing ? "Close" : "Cancel"}</button>
            {!isViewing && (
              <button className="btn btn-primary" onClick={handleCreateOrder} disabled={loading}>
                ✦ Confirm Production Order
              </button>
            )}
          </>
        }
      >
        <div className="page-grid" style={{ padding: '0', gap: '24px' }}>
          {/* Form */}
          <div style={{ flex: 1 }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, marginBottom: '16px', color: 'var(--color-primary)' }}>
              Production Parameters
            </h3>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Customer</label>
                <select
                  className="form-select"
                  value={form.customerId || ''}
                  onChange={(e) => setForm({ ...form, customerId: Number(e.target.value) })}
                  disabled={isViewing}
                >
                  <option value="">Select Customer</option>
                  {customers.map((c) => (
                    <option key={c.customerId} value={c.customerId}>{c.customerName}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Order Number</label>
                <input className="form-input" placeholder="ORD10001" value={form.orderNo} readOnly title="Auto-generated" style={{ backgroundColor: '#f8fafc', cursor: 'not-allowed' }} />
              </div>
            </div>

            <div className="form-row" style={{ marginBottom: '4px' }}>
              <div className="form-group">
                <label className="form-label">Color Selection</label>
                <select
                  className="form-select"
                  value={selectedColorName}
                  onChange={(e) => {
                    setSelectedColorName(e.target.value);
                    setForm({ ...form, labMasterId: undefined });
                  }}
                  disabled={isViewing}
                >
                  <option value="">Select Color</option>
                  {colors.map((c) => (
                    <option key={c.colorMasterId} value={c.colorName}>{c.colorName}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Lab No</label>
                <select
                  className="form-select"
                  value={form.labMasterId || ''}
                  onChange={(e) => setForm({ ...form, labMasterId: Number(e.target.value) })}
                  disabled={!selectedColorName || isViewing}
                >
                  <option value="">{selectedColorName ? 'Select Lab' : 'Select color first...'}</option>
                  {labs.filter((l) => {
                    const selectedColor = colors.find((c) => c.colorName === selectedColorName);
                    return selectedColor ? l.colorMasterId === selectedColor.colorMasterId : false;
                  }).map((l) => (
                    <option key={l.labMasterId} value={l.labMasterId}>{l.labCode || l.labName}</option>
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
                    onChange={(e) => setForm({ ...form, quantity: Number(e.target.value) })}
                    disabled={isViewing}
                  />
                  <span style={{ padding: '10px 14px', background: 'var(--color-border)', borderRadius: '0 8px 8px 0', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-muted)' }}>KG</span>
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
                    onChange={(e) => setForm({ ...form, weight: Number(e.target.value) })}
                    disabled={isViewing}
                  />
                  <span style={{ padding: '10px 14px', background: 'var(--color-border)', borderRadius: '0 8px 8px 0', fontSize: '13px', fontWeight: 600, color: 'var(--color-text-muted)' }}>KG</span>
                </div>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Fabric Type</label>
                <input className="form-input" placeholder="e.g. Cotton 100%" value={form.fabricType} onChange={(e) => setForm({ ...form, fabricType: e.target.value })} disabled={isViewing} />
              </div>
              <div className="form-group">
                <label className="form-label">Customer DC No.</label>
                <input className="form-input" placeholder="DC10001" value={form.custDcNo} readOnly title="Auto-generated" style={{ backgroundColor: '#f8fafc', cursor: 'not-allowed' }} />
              </div>
            </div>


          </div>

          {/* Preview */}
          <div style={{ width: '300px' }}>
            <div className="rc-cost-summary" style={{ margin: '0', background: 'var(--color-bg-white)', border: '1px solid var(--color-border)' }}>
              <div className="rc-cost-header">
                <h3 style={{ fontSize: '14px', fontWeight: 700 }}>Summary Preview</h3>
              </div>
              <div className="rc-cost-body" style={{ fontSize: '13px' }}>
                <div className="rc-cost-row"><span className="rc-cost-label">Customer</span><strong>{selectedCustomer?.customerName || '—'}</strong></div>
                <div className="rc-cost-row"><span className="rc-cost-label">Order No</span><strong>{form.orderNo || '—'}</strong></div>
                <div className="rc-cost-row"><span className="rc-cost-label">Fabric</span><strong>{form.fabricType || '—'}</strong></div>
                <div className="rc-cost-row">
                  <span className="rc-cost-label">Color / Lab</span>
                  <div style={{ textAlign: 'right' }}>
                    <strong>{selectedColorName || '—'}</strong>
                    {selectedLab && <div style={{ fontSize: '11px', color: 'var(--color-accent)' }}>{selectedLab.labCode || selectedLab.labName}</div>}
                  </div>
                </div>
                <div className="rc-cost-row"><span className="rc-cost-label">DC No</span><strong>{form.custDcNo || '—'}</strong></div>
                <hr className="rc-cost-divider" />
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginTop: '8px' }}>
                  <div style={{ textAlign: 'center', padding: '12px', background: 'var(--color-bg)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Quantity</div>
                    <div style={{ fontSize: '20px', fontWeight: 800 }}>{form.quantity || '0'}</div>
                  </div>
                  <div style={{ textAlign: 'center', padding: '12px', background: 'var(--color-bg)', borderRadius: '8px' }}>
                    <div style={{ fontSize: '10px', fontWeight: 600, color: 'var(--color-text-muted)', textTransform: 'uppercase' }}>Loading</div>
                    <div style={{ fontSize: '20px', fontWeight: 800 }}>{form.weight || '0'}</div>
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

