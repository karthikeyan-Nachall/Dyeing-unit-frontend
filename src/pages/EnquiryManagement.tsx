import { useState, useEffect, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { Select } from "../components/ui/select";

import {
  enquiryService,
  fabricService,
  lightSourceService,
  userService,
  customerService,
  colorService,
  processRouteService,
  finishRouteService
} from '../services/api';
import {
  Enquiry,
  FabricMaster,
  LightSourceMaster,
  ColorMaster,
  ProcessRoute,
  FinishRoute,
  EnquiryItem,
  ENQUIRY_PRIORITY,
  ENQUIRY_STATUS
} from '../types/types';
import {
  Plus, Pencil, Trash2, Search, Filter,
  Users, Mail, Phone, Calendar, Clock,
  UserCheck, AlertCircle, ChevronLeft, ChevronRight,
  ExternalLink, X, Building2, MapPin, Scale, Info, Layers, Palette, Route, User as UserIcon, MessageSquare,
  Check
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { emitEnquiryCreated } from '../lib/enquiryNotificationEvents';

const PAGE_SIZE = 8;

// Add custom styles for the requirement hover popover
const hoverStyles = `
  .group:hover .group-hover\\:block {
    display: block !important;
  }
  .animate-in {
    animation: animate-in 0.2s ease-out;
  }
  @keyframes animate-in {
    from { opacity: 0; transform: scale(0.95) translateY(10px); }
    to { opacity: 1; transform: scale(1) translateY(0); }
  }
`;

export default function EnquiryManagement() {
  const { addToast } = useToast();
  const { hasPermission, user } = useAuth();

  /* Permissions */
  const canRead = hasPermission('Enquiry', 'read');
  const canCreate = hasPermission('Enquiry', 'create');
  const canUpdate = hasPermission('Enquiry', 'update');
  const canDelete = hasPermission('Enquiry', 'delete');
  const canAssign = hasPermission('Enquiry', 'assign');
  const canChangeStatus = hasPermission('Enquiry', 'change_status');

  /* Data State */
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [fabrics, setFabrics] = useState<FabricMaster[]>([]);
  const [lightSources, setLightSources] = useState<LightSourceMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [routes, setRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);
  const [allCustomers, setAllCustomers] = useState<any[]>([]);

  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  /* Enquiry Form State */
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>({} as Enquiry);
  const [form, setForm] = useState<Partial<Enquiry>>({
    customerName: '',
    email: '',
    phone: '',
    companyName: '',
    companyAddress: '',
    weight: undefined,
    priority: 1,
    status: 1,
    fabricId: undefined,
    lightSourceId: undefined,
    reason: '',
    followUpDate: '',
    remarks: '',
    items: []
  });

  const [checkingCustomer, setCheckingCustomer] = useState(false);
  const [existingCustomer, setExistingCustomer] = useState<any>(null);
  const [nameSuggestions, setNameSuggestions] = useState<any[]>([]);
  const [showSuggestions, setShowSuggestions] = useState(false);
  const [activeColumn, setActiveColumn] = useState<string | null>(null);

  /* Load Masters */
  const loadMasters = useCallback(async () => {
    try {
      const [fabRes, lightRes, custRes, colorRes, routeRes, finishRes] = await Promise.all([
        fabricService.getAll(),
        lightSourceService.getAll(),
        customerService.getAll({ order: ['customerName ASC'] }),
        colorService.getAll(),
        processRouteService.getAll(),
        finishRouteService.getAll()
      ]);
      setFabrics(fabRes);
      setLightSources(lightRes);
      setAllCustomers(custRes);
      setColors(colorRes);
      setRoutes(routeRes);
      setFinishRoutes(finishRes);
    } catch (err) {
      console.error('Failed to load masters:', err);
    }
  }, []);

  const fetchEnquiries = useCallback(async () => {
    setLoading(true);
    try {
      const skip = page * PAGE_SIZE;
      const [data, count] = await Promise.all([
        enquiryService.getAll({
          limit: PAGE_SIZE,
          skip,
          order: ['createdAt DESC'],
          include: [
            { relation: 'customerMaster' },
            { relation: 'fabric' },
            { relation: 'lightSource' },
            {
              relation: 'items',
              scope: {
                include: [
                  { relation: 'fabric' },
                  { relation: 'color' }
                ]
              }
            }
          ]
        }),
        enquiryService.count()
      ]);
      setEnquiries(data);
      setTotalCount(count);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to fetch enquiries');
    } finally {
      setLoading(false);
    }
  }, [page, addToast]);

  useEffect(() => {
    if (canRead) {
      fetchEnquiries();
      loadMasters();
    }
  }, [canRead, fetchEnquiries, loadMasters]);

  /* Auto-calculate total weight */
  useEffect(() => {
    if (form.items) {
      const totalWeight = form.items.reduce((sum, item) => sum + (Number(item.weight) || 0), 0);
      if (totalWeight !== form.weight) {
        setForm(prev => ({ ...prev, weight: totalWeight }));
      }
    }
  }, [form.items, form.weight]);

  const handleNameChange = (val: string) => {
    setForm(prev => ({ ...prev, customerName: val }));
    if (val.trim().length > 1) {
      const filtered = allCustomers.filter(c =>
        c.customerName?.toLowerCase().includes(val.toLowerCase())
      );
      setNameSuggestions(filtered.slice(0, 5));
      setShowSuggestions(true);
    } else {
      setShowSuggestions(false);
    }
  };

  const selectCustomer = (c: any) => {
    setForm(prev => ({
      ...prev,
      customerName: c.customerName,
      customerMasterId: c.customerId,
      email: c.email || '',
      phone: c.phone || ''
    }));
    setExistingCustomer(c);
    setShowSuggestions(false);
  };

  const addItem = () => {
    setForm({
      ...form,
      items: [...(form.items || []), { fabricId: undefined, colorId: undefined, processRouteIds: [], finishRouteIds: [], weight: undefined, pantoneCode: '' }]
    });
  };

  const removeItem = (index: number) => {
    const newItems = [...(form.items || [])];
    newItems.splice(index, 1);
    setForm({ ...form, items: newItems });
  };

  const updateItem = (index: number, field: keyof EnquiryItem, value: any) => {
    const newItems = [...(form.items || [])];
    newItems[index] = { ...newItems[index], [field]: value };
    setForm({ ...form, items: newItems });
  };

  const handleSubmit = async () => {
    if (!form.email || !form.customerName) {
      addToast('error', 'Customer Name and Email are required');
      return;
    }

    if (form.status === 1) {
      if (!form.reason || !form.followUpDate) {
        addToast('error', 'Pending status requires Reason and Follow-up Date');
        return;
      }
    } else if (form.status === 2 || form.status === 3) {
      if (!form.remarks) {
        addToast('error', 'On Hold or Cancelled status requires Remarks');
        return;
      }
    }

    try {
      const payload: any = {
        customerName: form.customerName,
        email: form.email,
        phone: form.phone || undefined,
        companyName: form.companyName || undefined,
        companyAddress: form.companyAddress || undefined,
        weight: form.weight ? Number(form.weight) : undefined,
        priority: typeof form.priority === 'number' ? form.priority : Number(form.priority) || 1,
        status: typeof form.status === 'number' ? form.status : Number(form.status) || 1,
        fabricId: form.fabricId ? Number(form.fabricId) : undefined,
        lightSourceId: form.lightSourceId ? Number(form.lightSourceId) : undefined,
        customerMasterId: form.customerMasterId ? Number(form.customerMasterId) : undefined,
        items: form.items?.map(item => ({
          fabricId: item.fabricId ? Number(item.fabricId) : undefined,
          colorId: item.colorId ? Number(item.colorId) : undefined,
          processRouteIds: JSON.stringify(item.processRouteIds || []),
          finishRouteIds: JSON.stringify(item.finishRouteIds || []),
          pantoneCode: item.pantoneCode || undefined,
          weight: item.weight ? Number(item.weight) : undefined
        }))
      };

      if (form.reason?.trim()) payload.reason = form.reason;
      if (form.remarks?.trim()) payload.remarks = form.remarks;
      if (form.followUpDate) {
        payload.followUpDate = new Date(form.followUpDate).toISOString();
      }

      if (editingEnquiry?.id) {
        // For editing, backend might need special handling for items (e.g., delete existing and recreate)
        // For simplicity here, we send the whole payload and the controller should handle it.
        await enquiryService.patch(editingEnquiry.id, payload);
        addToast('success', 'Enquiry updated successfully');
      } else {
        payload.selfService = false;
        payload.createdBy = user?.username || 'Staff';
        const created = await enquiryService.create(payload as never);
        addToast('success', 'Enquiry created successfully');
        emitEnquiryCreated(
          (created as Enquiry) || {
            customerName: form.customerName,
            email: form.email,
            createdAt: new Date().toISOString(),
          }
        );
      }
      setEditingEnquiry(null);
      resetForm();
      fetchEnquiries();
    } catch (err: any) {
      addToast('error', err.response?.data?.error?.message || 'Failed to save enquiry');
    }
  };

  const resetForm = () => {
    setForm({
      customerName: '',
      email: '',
      phone: '',
      companyName: '',
      companyAddress: '',
      weight: undefined,
      priority: 1,
      status: 1,
      fabricId: undefined,
      lightSourceId: undefined,
      reason: '',
      followUpDate: '',
      remarks: '',
      items: []
    });
    setEditingEnquiry(null);
    setExistingCustomer(null);
    setActiveColumn(null);
  };

  const openEdit = (e: Enquiry, col: string | null = null) => {
    setEditingEnquiry(e);
    setActiveColumn(col);
    setForm({
      customerName: e.customerName,
      email: e.email,
      phone: e.phone,
      companyName: e.companyName || '',
      companyAddress: e.companyAddress || '',
      weight: e.weight,
      priority: e.priority,
      status: e.status,
      fabricId: e.fabricId,
      lightSourceId: e.lightSourceId,
      customerMasterId: e.customerMasterId,
      reason: e.reason || '',
      followUpDate: e.followUpDate ? new Date(e.followUpDate).toISOString().split('T')[0] : '',
      remarks: e.remarks || '',
      items: e.items?.map(item => ({
        ...item,
        processRouteIds: typeof item.processRouteIds === 'string' ? JSON.parse(item.processRouteIds) : (item.processRouteIds || []),
        finishRouteIds: typeof item.finishRouteIds === 'string' ? JSON.parse(item.finishRouteIds) : (item.finishRouteIds || []),
        pantoneCode: item.pantoneCode || ''
      })) || []
    });
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Are you sure you want to delete this enquiry?')) return;
    try {
      await enquiryService.delete(id);
      addToast('success', 'Enquiry deleted');
      fetchEnquiries();
    } catch (err) {
      addToast('error', 'Failed to delete');
    }
  };

  if (!canRead) {
    return (
      <div className="page-content center-flex">
        <AlertCircle size={48} className="text-muted mb-4" />
        <h2>Access Denied</h2>
        <p>You do not have permission to view enquiries.</p>
      </div>
    );
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Enquiry Module' }, { label: 'Management', active: true }]}
        searchPlaceholder="Filter enquiries by client..."
        onSearch={setSearchQuery}
        toolbarBeforeSearch={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <MessageSquare size={14} /> {totalCount} Enquiries
            </span>
            {!editingEnquiry && canCreate && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => { resetForm(); setEditingEnquiry({} as Enquiry); }}
              >
                <Plus size={18} /> New Request
              </button>
            )}
          </>
        }
      />

      <div className="page-content">
        <div className={editingEnquiry ? "page-grid" : ""} style={editingEnquiry ? { gridTemplateColumns: '1fr 450px' } : {}}>
          <div className="table-container">
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Inbound Enquires</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Showing {enquiries.length} recent enquiries
                </span>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner />
            ) : (
              <>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Enquiry ID</th>
                      <th>Company / Email</th>
                      <th>Priority</th>
                      <th>Status</th>
                      <th>Created By</th>
                      <th>Created At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {enquiries.length === 0 ? (
                      <tr><td colSpan={6} style={{ textAlign: 'center', padding: '40px' }}>No enquiries found.</td></tr>
                    ) : enquiries.filter(e => e.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) || e.companyName?.toLowerCase().includes(searchQuery.toLowerCase())).map((e) => (
                      <tr key={e.id} className={editingEnquiry?.id === e.id ? "active-row" : ""} style={{ cursor: canUpdate ? 'pointer' : 'default' }}>
                        <td style={{ fontWeight: 600, color: '#1e293b' }}>
                          ENQ{10000 + (e.id || 0)}
                        </td>
                        <td
                          className={editingEnquiry?.id === e.id && activeColumn === 'customer' ? "active-cell" : ""}
                          style={{ maxWidth: '250px' }}
                          onClick={() => canUpdate && openEdit(e, 'customer')}
                        >
                          <div style={{ fontWeight: 600, color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Building2 size={12} /> {e.companyName || 'Unknown Company'}
                            {e.selfService ? (
                              <span className="badge badge-info" style={{ fontSize: '9px', padding: '2px 4px' }}>Customer</span>
                            ) : (
                              <span className="badge badge-pending" style={{ fontSize: '9px', padding: '2px 4px' }}>Self-Service</span>
                            )}
                          </div>
                          <div style={{ fontSize: '12px', color: 'var(--color-text-muted)', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '4px' }}>
                            <Mail size={12} /> {e.email}
                          </div>
                        </td>
                        <td
                          className={editingEnquiry?.id === e.id && activeColumn === 'priority' ? "active-cell" : ""}
                          onClick={() => canUpdate && openEdit(e, 'priority')}
                        >
                          <span className={`badge ${e.priority === 3 ? 'badge-error' :
                              e.priority === 2 ? 'badge-warning' :
                                'badge-info'
                            }`}>
                            {ENQUIRY_PRIORITY[e.priority as keyof typeof ENQUIRY_PRIORITY] || e.priority}
                          </span>
                        </td>
                        <td
                          className={editingEnquiry?.id === e.id && activeColumn === 'status' ? "active-cell" : ""}
                          onClick={() => canUpdate && openEdit(e, 'status')}
                        >
                          <span className={`badge ${e.status === 0 ? 'badge-verified' :
                              e.status === 1 ? 'badge-pending' :
                                e.status === 2 ? 'badge-warning' :
                                  'badge-error'
                            }`}>
                            {ENQUIRY_STATUS[e.status as keyof typeof ENQUIRY_STATUS] || e.status}
                          </span>
                        </td>
                        <td
                          className={editingEnquiry?.id === e.id && activeColumn === 'created' ? "active-cell" : ""}
                          onClick={() => canUpdate && openEdit(e, 'created')}
                        >
                          <div style={{ fontSize: '13px', fontWeight: 500 }}>{e.createdBy || 'System'}</div>
                        </td>
                        <td style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.4' }}>
                          <div style={{ fontWeight: 500, color: '#475569' }}>
                            {new Date(e.createdAt || '').toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}
                          </div>
                          <div style={{ fontSize: '10px' }}>
                            {new Date(e.createdAt || '').toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: true })}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>

                {!searchQuery && totalPages > 1 && (
                  <div className="table-pagination">
                    <span className="table-pagination-info">
                      Page {page + 1} of {totalPages}
                    </span>
                    <div className="table-pagination-btns">
                      <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                        <ChevronLeft size={14} />
                      </button>
                      <button disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}>
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {editingEnquiry && (
            <div className="card" style={{ position: 'sticky', top: '24px', maxHeight: 'calc(100vh - 120px)', overflowY: 'auto', padding: '24px' }}>
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title">
                    {editingEnquiry.id ? 'Review Request' : 'New Inbound Request'}
                  </h3>
                  <span className="form-panel-header__subtitle">
                    {editingEnquiry.id ? `ENQ${10000 + editingEnquiry.id}` : 'Drafting Stage'}
                  </span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={() => setEditingEnquiry(null)} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              {/* Section 1: Customer & Company */}
              <div style={{ marginBottom: '32px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <UserIcon size={16} /> Customer Profile
                </h4>
                <div className="form-group" style={{ position: 'relative' }}>
                  <label className="form-label">Full Name</label>
                  <input
                    className="form-input"
                    placeholder="Search or enter name"
                    value={form.customerName}
                    onChange={(e) => handleNameChange(e.target.value)}
                    onBlur={() => setTimeout(() => setShowSuggestions(false), 200)}
                  />
                  {showSuggestions && nameSuggestions.length > 0 && (
                    <div className="suggestions-dropdown">
                      {nameSuggestions.map(c => (
                        <div
                          key={c.customerId}
                          className="suggestion-item"
                          onClick={() => selectCustomer(c)}
                          onMouseDown={(e) => e.preventDefault()}
                        >
                          <div style={{ fontWeight: 600, fontSize: '13px' }}>{c.customerName}</div>
                          <div style={{ fontSize: '11px', color: '#6b7280' }}>{c.email}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>

                  <div className="form-group">
                    <label className="form-label">Email</label>
                    <input className="form-input" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Phone</label>
                    <input className="form-input" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Company Name</label>
                  <input className="form-input" value={form.companyName} onChange={(e) => setForm({ ...form, companyName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Company Address</label>
                  <textarea className="form-input" rows={2} value={form.companyAddress} onChange={(e) => setForm({ ...form, companyAddress: e.target.value })} />
                </div>
              </div>

              {/* Section 2: Items */}
              <div style={{ marginBottom: '32px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Layers size={16} /> Enquiry Items
                  </h4>
                  <button className="btn btn-secondary" onClick={addItem} style={{ height: '28px', padding: '0 8px', fontSize: '11px' }}>
                    <Plus size={12} /> Add Item
                  </button>
                </div>

                <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  {form.items?.map((item, idx) => {
                    const otherItemsFabricIds = (form.items || [])
                      .filter((_, i) => i !== idx)
                      .map(i => Number(i.fabricId))
                      .filter(Boolean);

                    return (
                      <div key={idx} style={{ padding: '16px', background: '#f8fafc', borderRadius: '10px', border: '1px solid #e2e8f0', position: 'relative' }}>
                        <button onClick={() => removeItem(idx)} style={{ position: 'absolute', top: '8px', right: '8px', color: '#94a3b8', background: 'none', border: 'none', cursor: 'pointer' }}>
                          <X size={14} />
                        </button>
                        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>

                          <div>
                            <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}>Fabric</label>
                             <Select
                               value={item.fabricId ? String(item.fabricId) : ""}
                               onValueChange={(val) => updateItem(idx, 'fabricId', val)}
                               className="h-8 text-[12px]"
                               placeholder="Select"
                               options={fabrics
                                 .filter(f => !otherItemsFabricIds.includes(f.fabricId!))
                                 .map(f => ({ value: String(f.fabricId), label: f.fabricName }))}
                             />

                          </div>

                          <div>
                            <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}>Color</label>
                             <Select
                               value={item.colorId ? String(item.colorId) : ""}
                               onValueChange={(val) => updateItem(idx, 'colorId', val)}
                               className="h-8 text-[12px]"
                               placeholder="Select"
                               options={colors.map(c => ({ value: String(c.colorMasterId), label: c.colorName }))}
                             />

                          </div>

                          <div>
                            <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}>Pantone Code</label>
                            <input
                              className="form-input"
                              style={{ padding: '4px 8px', height: '32px', fontSize: '12px' }}
                              placeholder="e.g. 19-4052"
                              value={item.pantoneCode || ''}
                              onChange={(e) => updateItem(idx, 'pantoneCode', e.target.value)}
                            />
                          </div>
                          <div>
                            <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}>Weight (kg)</label>
                            <input type="number" className="form-input" style={{ padding: '4px 8px', height: '32px', fontSize: '12px' }} value={item.weight || ''} onChange={(e) => updateItem(idx, 'weight', e.target.value)} />
                          </div>
                          {/* Process Routes */}
                          <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                              <Route size={12} /> Process Routes
                            </label>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                               <Select
                                 value=""
                                 onValueChange={(val) => {
                                   const v = Number(val);
                                   if (!v) return;
                                   const currentIds = (item.processRouteIds || []).map((id: any) => Number(id));
                                   if (!currentIds.includes(v)) {
                                     updateItem(idx, 'processRouteIds', [...currentIds, v]);
                                   }
                                 }}
                                 placeholder="Add Process Route..."
                                 className="h-10 text-xs"
                                 options={routes
                                   .filter(r => !(item.processRouteIds || []).map((id: any) => Number(id)).includes(Number(r.routeId)))
                                   .map(r => ({ value: String(r.routeId), label: r.routeName }))}
                               />



                              {/* Selected Tags */}
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {(item.processRouteIds || []).map((rid: any) => {
                                  const r = routes.find(route => Number(route.routeId) === Number(rid));
                                  if (!r) return null;
                                  return (
                                    <div key={rid} style={{
                                      display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 8px',
                                      background: 'var(--color-primary)', color: 'white', borderRadius: '4px', fontSize: '10px', fontWeight: 600
                                    }}>
                                      {r.routeName}
                                      <X size={12} style={{ cursor: 'pointer' }} onClick={() => {
                                        const nextIds = (item.processRouteIds || []).filter((id: any) => Number(id) !== Number(rid));
                                        updateItem(idx, 'processRouteIds', nextIds);
                                      }} />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                          {/* Finish Routes */}
                          <div style={{ gridColumn: 'span 2' }}>
                            <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', marginBottom: '6px' }}>
                              <Layers size={12} /> Finish Routes
                            </label>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                               <Select
                                 value=""
                                 onValueChange={(val) => {
                                   const v = Number(val);
                                   if (!v) return;
                                   const currentIds = (item.finishRouteIds || []).map((id: any) => Number(id));
                                   if (!currentIds.includes(v)) {
                                     updateItem(idx, 'finishRouteIds', [...currentIds, v]);
                                   }
                                 }}
                                 placeholder="Add Finish Route..."
                                 className="h-10 text-xs"
                                 options={finishRoutes
                                   .filter(r => !(item.finishRouteIds || []).map((id: any) => Number(id)).includes(Number(r.routeId)))
                                   .map(r => ({ value: String(r.routeId), label: r.routeName }))}
                               />



                              {/* Selected Tags */}
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                                {(item.finishRouteIds || []).map((rid: any) => {
                                  const r = finishRoutes.find(route => Number(route.routeId) === Number(rid));
                                  if (!r) return null;
                                  return (
                                    <div key={rid} style={{
                                      display: 'flex', alignItems: 'center', gap: '6px', padding: '4px 8px',
                                      background: '#6366f1', color: 'white', borderRadius: '4px', fontSize: '10px', fontWeight: 600
                                    }}>
                                      {r.routeName}
                                      <X size={12} style={{ cursor: 'pointer' }} onClick={() => {
                                        const nextIds = (item.finishRouteIds || []).filter((id: any) => Number(id) !== Number(rid));
                                        updateItem(idx, 'finishRouteIds', nextIds);
                                      }} />
                                    </div>
                                  );
                                })}
                              </div>
                            </div>
                          </div>

                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Section 3: Configuration */}
              <div style={{ marginBottom: '32px' }}>
                <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <Settings size={16} /> Global Configuration
                </h4>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Priority</label>
                    <Select
                      value={String(form.priority)}
                      onValueChange={(val) => setForm({ ...form, priority: Number(val) })}
                      options={[0, 1, 2, 3].map(v => ({ value: String(v), label: ENQUIRY_PRIORITY[v as keyof typeof ENQUIRY_PRIORITY] }))}
                    />

                  </div>
                  <div className="form-group">
                    <label className="form-label">Light Source</label>
                    <Select
                      value={form.lightSourceId ? String(form.lightSourceId) : ""}
                      onValueChange={(val) => setForm({ ...form, lightSourceId: Number(val) })}
                      placeholder="Select"
                      options={lightSources.map(ls => ({ value: String(ls.lightSourceId), label: ls.lightSourceName }))}
                    />

                  </div>

                </div>
                <div className="form-group">
                  <label className="form-label">Total Weight (kg)</label>
                  <input
                    type="number"
                    className="form-input"
                    style={{ background: '#f1f5f9', fontWeight: 600 }}
                    value={form.weight || ''}
                    readOnly
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Status</label>
                  <Select
                    value={String(form.status)}
                    onValueChange={(val) => setForm({ ...form, status: Number(val) })}
                    disabled={!canChangeStatus && !!editingEnquiry.id}
                    options={Object.keys(ENQUIRY_STATUS).map(v => ({ value: v, label: ENQUIRY_STATUS[Number(v) as keyof typeof ENQUIRY_STATUS] }))}
                  />

                </div>


                {form.status === 2 && (
                  <div className="form-group">
                    <label className="form-label">Follow-up Date <span style={{ color: 'red' }}>*</span></label>
                    <input type="date" className="form-input" value={form.followUpDate || ''} onChange={(e) => setForm({ ...form, followUpDate: e.target.value })} />
                  </div>
                )}
                {(form.status === 1 || form.status === 2 || form.status === 12) && (
                  <div className="form-group">
                    <label className="form-label">Remarks <span style={{ color: 'red' }}>*</span></label>
                    <textarea className="form-input" value={form.remarks || ''} onChange={(e) => setForm({ ...form, remarks: e.target.value })} rows={2} />
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: 'auto', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={() => setEditingEnquiry(null)}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit} disabled={!canUpdate && !!editingEnquiry.id}>
                  {editingEnquiry.id ? 'Update Record' : 'Create Record'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}

// Add missing lucide icons
import { Settings } from 'lucide-react';
