import { useEffect, useState, useMemo } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { customerService, colorService, mlrService, orderService } from '../services/api';
import type { CustomerMaster, ColorMaster, MlrMaster, Order } from '../types/types';
import { Eye, Plus, Trash2, Pencil, ClipboardList, Banknote, Clock, X, FileText, FileSpreadsheet } from 'lucide-react';
import RateCalculatorPreview from '../components/RateCalculatorPreview';
import {
  lineAmountFromRecipeItem,
  chemicalDyeTotalsFromRecipe,
} from '../utils/quotationRecipeTotals';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

type ModalMode = 'closed' | 'create' | 'view' | 'edit';

function normalizeColorIds(raw: unknown): number[] {
  if (!raw) return [];
  if (!Array.isArray(raw)) return [];
  return raw.map((x) => Number(x)).filter((n) => !Number.isNaN(n));
}

/** Prefer persisted color_master_ids; otherwise infer from included mlr → color. */
function orderColorIds(o: Order): number[] {
  const fromField = normalizeColorIds((o as Order).colorMasterIds);
  if (fromField.length) return fromField;
  const single =
    o.mlrMaster?.colorMasterId;
  return single != null ? [Number(single)] : [];
}

function colorNamesForOrder(o: Order, colorList: ColorMaster[]): string {
  const ids = orderColorIds(o);
  if (!ids.length) return o.mlrMaster?.colorMaster?.colorName || '—';
  const names = ids
    .map((id) => colorList.find((c) => c.colorMasterId === id)?.colorName)
    .filter(Boolean) as string[];
  return names.length ? names.join(', ') : o.mlrMaster?.colorMaster?.colorName || '—';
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
  const [mlrs, setMlrs] = useState<MlrMaster[]>([]);
  const [orders, setOrders] = useState<Order[]>([]);

  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [modalMode, setModalMode] = useState<ModalMode>('closed');
  const [editingOrderId, setEditingOrderId] = useState<number | undefined>();
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedColorIds, setSelectedColorIds] = useState<number[]>([]);
  
  // Quotation Modal Logic
  const [quoModalOpen, setQuoModalOpen] = useState(false);
  const [quoCustomerId, setQuoCustomerId] = useState<number | null>(null);
  const [previewingQuo, setPreviewingQuo] = useState<Order | null>(null);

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
  
  const customerQuos = useMemo(() => {
    if (quoCustomerId === null) return [];
    return orders.filter(o => o.customerId === quoCustomerId && o.orderType === 'QUOTATION');
  }, [orders, quoCustomerId]);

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

  const loadData = () => {
    setLoading(true);
    const filter = {
      include: [
        { relation: 'customer' },
        {
          relation: 'mlrMaster',
          scope: { include: [{ relation: 'colorMaster' }] },
        },
      ],
      order: ['createdAt DESC'],
    };

    Promise.all([
      customerService.getAll(),
      colorService.getAll(),
      mlrService.getAll(),
      orderService.getAll(filter),
    ])
      .then(([custs, cols, ms, ords]) => {
        setCustomers(custs.filter((c) => c.customerId != null));
        setColors(cols.filter((c) => c.colorMasterId != null));
        setMlrs(ms);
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

  const formatExportNumber = (num: number) => {
    return new Intl.NumberFormat('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    }).format(num);
  };

  const exportOrderToExcel = (order: Order) => {
    try {
      const savedRecipe = order.recipe as any[] || [];
      const savedBreakdown = (order.costBreakdown as any[]) || [];
      const customerName = order.customer?.customerName || customers.find(c => c.customerId === order.customerId)?.customerName || 'N/A';
      const colorName = order.mlrMaster?.colorMaster?.colorName || 'N/A';
      const mlrCode = order.mlrMaster?.mlrCode || 'N/A';

      const wsData: any[][] = [
        ["Ganapathy Process"],
        ["123 Industrial Area, Tirupur - 641652"],
        ["Email: contact@Ganapathyprocess.com"],
        [],
        ["Rate Calculation Recipe"],
        [`Customer: ${customerName}`],
        [`Color: ${colorName}`],
        [`MLR No: ${mlrCode}`],
        [`Date: ${formatDate(order.createdAt)}`],
        [],
        ["Stage / Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"]
      ];

      savedRecipe.forEach((stage, sIdx) => {
        wsData.push([`${sIdx + 1}. ${stage.stageName}`]);
        const breakdown = savedBreakdown.find(cb => cb.stage === stage.stageName) || savedBreakdown[sIdx];

        (stage.items || []).forEach((item: any) => {
          wsData.push([
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            Number(item.quantity || 0),
            Number(item.rate || 0),
            Number(item.amount || (Number(item.quantity || 0) * Number(item.rate || 0)))
          ]);
        });

        wsData.push(["", "", "", "Stage Total", Number(breakdown?.cost || 0)]);
        wsData.push([]);
      });

      wsData.push(["", "", "", "Grand Total", Number(order.totalCost || 0)]);

      const ws = XLSX.utils.aoa_to_sheet(wsData);
      ws['!cols'] = [{ wch: 25 }, { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 20 }];
      
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Quotation");
      XLSX.writeFile(wb, `Quotation_${order.orderNo || 'Recipe'}.xlsx`);
      addToast('success', 'Exported to Excel successfully!');
    } catch (err) {
      addToast('error', 'Failed to export to Excel');
    }
  };

  const exportOrderToPdf = (order: Order) => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;
      const customerName = order.customer?.customerName || customers.find(c => c.customerId === order.customerId)?.customerName || 'N/A';
      const colorName = order.mlrMaster?.colorMaster?.colorName || 'N/A';
      const mlrCode = order.mlrMaster?.mlrCode || 'N/A';

      doc.setFontSize(16);
      doc.setFont("helvetica", "bold");
      doc.text("Ganapathy Process", pageWidth / 2, 15, { align: "center" });

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text("123 Industrial Area, Tirupur - 641652", pageWidth / 2, 21, { align: "center" });
      doc.text("Email: contact@Ganapathyprocess.com", pageWidth / 2, 26, { align: "center" });

      doc.setDrawColor(200, 200, 200);
      doc.setLineWidth(0.5);
      doc.line(14, 30, pageWidth - 14, 30);

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Rate Calculation Recipe", 14, 38);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Customer: ${customerName}`, 14, 45);
      doc.text(`Color: ${colorName}`, 14, 50);
      doc.text(`MLR No: ${mlrCode}`, 14, 55);
      doc.text(`Quo No: ${order.orderNo || '—'}`, pageWidth - 60, 45);
      doc.text(`Date: ${formatDate(order.createdAt)}`, pageWidth - 60, 50);

      const tableColumn = ["Stage / Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"];
      const tableRows: any[][] = [];

      const savedRecipe = order.recipe as any[] || [];
      const savedBreakdown = (order.costBreakdown as any[]) || [];

      savedRecipe.forEach((stage, sIdx) => {
        tableRows.push([
          { content: `${sIdx + 1}. ${stage.stageName}`, colSpan: 5, styles: { fillColor: [226, 232, 240], fontStyle: 'bold' } }
        ]);

        const breakdown = savedBreakdown.find(cb => cb.stage === stage.stageName) || savedBreakdown[sIdx];

        (stage.items || []).forEach((item: any) => {
          tableRows.push([
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            formatExportNumber(Number(item.quantity || 0)),
            formatExportNumber(Number(item.rate || 0)),
            formatExportNumber(Number(item.amount || (Number(item.quantity || 0) * Number(item.rate || 0))))
          ]);
        });

        tableRows.push([
          { content: `${stage.stageName} Total`, colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatExportNumber(Number(breakdown?.cost || 0)), styles: { halign: 'right', fontStyle: 'bold' } }
        ]);
      });

      tableRows.push([
        { content: 'Grand Total Cost', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } },
        { content: formatExportNumber(Number(order.totalCost || 0)), styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } }
      ]);

      autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: 65,
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 4 },
        headStyles: { fillColor: [26, 58, 107], textColor: [255, 255, 255] }
      });

      doc.save(`Quotation_${order.orderNo || 'Recipe'}.pdf`);
      addToast('success', 'Exported to PDF successfully!');
    } catch (err) {
      console.error(err);
      addToast('error', 'Failed to export to PDF');
    }
  };

  const filteredOrders = orders.filter(
    (o) => {
      // Always hide quotations from main list
      if (o.orderType === 'QUOTATION') return false;
      
      const searchMatch = (
        o.orderNo?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        o.customer?.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        colorNamesForOrder(o, colors).toLowerCase().includes(searchQuery.toLowerCase())
      );
      
      return searchMatch;
    }
  );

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
              Manage production cycles and customer recipes.
            </p>
          </div>
          <div style={{ display: 'flex', gap: '12px' }}>
            <button className="btn btn-primary" onClick={handleOpenCreateModal}>
              <Plus size={18} /> Create New Order
            </button>
          </div>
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
                      <th>Type</th>
                      <th>Customer</th>
                      <th>Color</th>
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
                              <button
                                className="action-btn"
                                style={{ color: 'var(--color-warning)' }}
                                title="Customer Quotations"
                                onClick={() => {
                                  setQuoCustomerId(o.customerId);
                                  setQuoModalOpen(true);
                                }}
                              >
                                <Banknote size={16} />
                              </button>
                              <button
                                className="action-btn"
                                title="View details"
                                onClick={() => handleViewOrder(o)}
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                className="action-btn"
                                title="Edit"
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
              {customerQuos.length === 0 ? (
                <tr>
                  <td colSpan={6} className="empty-state">No quotations found.</td>
                </tr>
              ) : (
                customerQuos.map((q) => (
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

      {/* History Preview Modal */}
      {previewingQuo && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1100, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '1000px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><Eye size={20} color="var(--color-primary)" /> View Quotation Recipe</h2>
              <button onClick={() => setPreviewingQuo(null)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: '16px', flex: 1, background: '#f8fafc' }}>
              {(() => {
                const savedRecipe = previewingQuo.recipe as any[] || [];
                const savedBreakdown = (previewingQuo.costBreakdown as any[]) || [];
                const { totalChemicalCost, totalDyeCost } = chemicalDyeTotalsFromRecipe(savedRecipe);

                const computedStages = savedRecipe.map((stage, idx) => {
                  const breakdown = savedBreakdown.find(cb => cb.stage === stage.stageName) || savedBreakdown[idx];

                  return {
                    id: stage.id || String(idx),
                    stageName: stage.stageName,
                    stageTotal: breakdown?.cost || 0,
                    items: (stage.items || []).map((item: any) => ({
                      ...item,
                      amount: lineAmountFromRecipeItem(item),
                    })),
                  };
                });

                return (
                  <RateCalculatorPreview
                    customerName={previewingQuo.customer?.customerName || customers.find(c => c.customerId === previewingQuo.customerId)?.customerName || 'N/A'}
                    colorName={previewingQuo.mlrMaster?.colorMaster?.colorName || 'N/A'}
                    labCode={previewingQuo.mlrMaster?.mlrCode || 'N/A'}
                    computedStages={computedStages}
                    totalChemicalCost={totalChemicalCost}
                    totalDyeCost={totalDyeCost}
                    grandTotal={previewingQuo.totalCost || 0}
                  />
                );
              })()}
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '12px', background: '#fff', borderRadius: '0 0 8px 8px' }}>
              <button className="btn btn-secondary" onClick={() => setPreviewingQuo(null)}>Close</button>
              <button className="btn btn-secondary" onClick={() => exportOrderToPdf(previewingQuo)}><FileText size={16} /> Export PDF</button>
              <button className="btn btn-success" onClick={() => exportOrderToExcel(previewingQuo)}><FileSpreadsheet size={16} /> Export Excel</button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
