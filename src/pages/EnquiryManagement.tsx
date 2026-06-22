import { useState, useEffect, useCallback, Fragment } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { Select } from "../components/ui/select";
import { DatePicker } from "../components/ui/date-picker";

import {
  enquiryService,
  fabricService,
  lightSourceService,
  userService,
  customerService,
  colorService,
  processRouteService,
  finishRouteService,
  labCardService,
} from '../services/api';
import {
  Enquiry,
  FabricMaster,
  LightSourceMaster,
  ColorMaster,
  ProcessRoute,
  FinishRoute,
  EnquiryItem,
  CustomerMaster,
  ENQUIRY_PRIORITY,
  ENQUIRY_STATUS
} from '../types/types';
import {
  Plus, Pencil, Trash2, Search, Filter,
  Users, Mail, Phone, Calendar, Clock,
  UserCheck, AlertCircle, ChevronLeft, ChevronRight,ChevronDown,
  ExternalLink, X, Building2, MapPin, Scale, Info, Layers, Route, User as UserIcon, MessageSquare,
  Check,
  Settings,
  Truck,
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { emitEnquiryCreated } from '../lib/enquiryNotificationEvents';

import EnquiryLineItemsNestedTable from '../components/EnquiryLineItemsNestedTable';
import LotInwardModal from '../components/LotInwardModal';
import { getApiErrorMessage } from '../utils/utils';

const PAGE_SIZE = 8;

const LOT_LINE_OPTIONS = [
  { value: 'Lot Not Received', label: 'Lot Not Received' },
  { value: 'Lot In', label: 'Lot In' },
  { value: 'Lot Out', label: 'Lot Out' },
];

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
  const [labCardStatusMap, setLabCardStatusMap] = useState<Record<number, string | null>>({});
  const [fabrics, setFabrics] = useState<FabricMaster[]>([]);
  const [lightSources, setLightSources] = useState<LightSourceMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [routes, setRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);
  const [allCustomers, setAllCustomers] = useState<CustomerMaster[]>([]);

  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  /* Enquiry Form State */
  const [editingEnquiry, setEditingEnquiry] = useState<Enquiry | null>(null);
  const [form, setForm] = useState<Partial<Enquiry>>({
    customerName: '',
    email: '',
    phone: '',
    companyName: '',
    companyAddress: '',
    weight: undefined,
    priority: 1,
    status: 0,
    fabricId: undefined,
    lightSourceId: undefined,
    reason: '',
    followUpDate: '',
    remarks: '',
    finishingDA: '',
    finishingGSM: undefined,
    dcNo: '',
    dcDate: '',
    expectedDeliveryDate: '',
    items: []
  });

  const [existingCustomer, setExistingCustomer] = useState<CustomerMaster | null>(null);
  const [companySuggestions, setCompanySuggestions] = useState<CustomerMaster[]>([]);
  const [showCompanySuggestions, setShowCompanySuggestions] = useState(false);
  const [lotInPending, setLotInPending] = useState<{ enquiryId: number; itemId: number } | null>(null);
  const [lotInSaving, setLotInSaving] = useState(false);
  const [activeColumn, setActiveColumn] = useState<string | null>(null);
  const [restrictedMode, setRestrictedMode] = useState(false);
  const [expandedRows, setExpandedRows] = useState<Set<number>>(new Set());
  const [assignableUsers, setAssignableUsers] = useState<Array<{ id: number; username: string }>>([]);
  const [itemsCollapsed, setItemsCollapsed] = useState(false);
  const [expandedItemIdx, setExpandedItemIdx] = useState<number | null>(null);

  /* Load Masters */
  const loadMasters = useCallback(async () => {
    try {
      const [fabRes, lightRes, custRes, colorRes, routeRes, finishRes, assignRes] = await Promise.all([
        fabricService.getAll(),
        lightSourceService.getAll(),
        customerService.getAll({ order: ['customerName ASC'] }),
        colorService.getAll(),
        processRouteService.getAll(),
        finishRouteService.getAll(),
        userService.getAssignable().catch(() => ({ data: [] })),
      ]);
      setFabrics(fabRes);
      setLightSources(lightRes);
      setAllCustomers(custRes);
      setColors(colorRes);
      setRoutes(routeRes);
      setFinishRoutes(finishRes);
      const rawList = Array.isArray((assignRes as { data?: unknown })?.data)
        ? (assignRes as { data: Array<{ id?: string; username?: string }> }).data
        : Array.isArray(assignRes)
          ? (assignRes as Array<{ id?: string; username?: string }>)
          : [];
      setAssignableUsers(
        rawList
          .map((u) => ({
            id: Number(u.id),
            username: u.username || '',
          }))
          .filter((u) => !Number.isNaN(u.id)),
      );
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
            { relation: 'assignee' },
            {
              relation: 'items',
              scope: {
                include: [
                  { relation: 'fabric' },
                  { relation: 'color' },
                  { relation: 'assignee' },
                ]
              }
            }
          ]
        }),
        enquiryService.count()
      ]);
      setEnquiries(data);
      setTotalCount(count);
      const itemIds = data.flatMap((e) => (e.items ?? []).map((i) => i.id).filter(Boolean)) as number[];
      if (itemIds.length) {
        try {
          const statusMap = await labCardService.getStatusMap(itemIds);
          setLabCardStatusMap(statusMap);
        } catch {
          setLabCardStatusMap({});
        }
      } else {
        setLabCardStatusMap({});
      }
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

  const handleCompanyNameChange = (val: string) => {
    setForm((prev) => ({
      ...prev,
      companyName: val,
      customerMasterId: undefined,
    }));
    setExistingCustomer(null);
    const q = val.trim();
    if (q.length > 1) {
      const filtered = allCustomers.filter((c) =>
        c.customerName?.toLowerCase().includes(q.toLowerCase()),
      );
      setCompanySuggestions(filtered.slice(0, 8));
      setShowCompanySuggestions(true);
    } else {
      setShowCompanySuggestions(false);
    }
  };

  const selectCustomer = (c: CustomerMaster) => {
    setForm((prev) => ({
      ...prev,
      companyName: c.customerName || '',
      customerName: c.contactPerson || prev.customerName || '',
      customerMasterId: c.customerId,
      email: c.email || '',
      phone: c.phone || '',
      companyAddress: c.address || prev.companyAddress || '',
    }));
    setExistingCustomer(c);
    setShowCompanySuggestions(false);
  };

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
      fetchEnquiries();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to save lot inward details'));
    } finally {
      setLotInSaving(false);
    }
  };

  const handlePatchLotStatus = async (enquiryId: number, itemId: number, lotStatus: string) => {
    if (lotStatus === 'Lot In') {
      setLotInPending({ enquiryId, itemId });
      return;
    }
    try {
      await enquiryService.patchItemLotStatus(enquiryId, itemId, { lotStatus });
      addToast('success', 'Lot status updated');
      fetchEnquiries();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to update lot status'));
    }
  };

  const addItem = () => {
    const nextLine = (form.items?.length || 0) + 1;
    const newItems = [
      ...(form.items || []),
      {
        fabricId: undefined,
        colorId: undefined,
        processRouteIds: [],
        finishRouteIds: [],
        weight: undefined,
        pantoneCode: '',
        lotStatus: 'Lot Not Received',
        status: 0,
        lineNo: nextLine,
        assignedTo: user?.id ? Number(user.id) : undefined,
      },
    ];
    setForm({ ...form, items: newItems });
    setExpandedItemIdx(newItems.length - 1);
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
    if (!form.companyName?.trim() || !form.email?.trim() || !form.customerName?.trim()) {
      addToast('error', 'Company name, contact person, and email are required');
      return;
    }

    const lines = form.items || [];
    if (lines.some((it) => it.status === 1 || it.status === 12) && !form.remarks?.trim()) {
      addToast('error', 'Remarks are required when any line is Pending Review or Cancelled');
      return;
    }
    if (lines.some((it) => it.status === 2) && (!form.remarks?.trim() || !form.followUpDate)) {
      addToast('error', 'On Hold on any line requires remarks and follow-up date');
      return;
    }

    try {
      const maxLineStatus =
        lines.length > 0
          ? Math.max(...lines.map((it) => Number(it.status ?? 0)))
          : Number(form.status ?? 0);

      const payload: any = {
        customerName: form.customerName,
        email: form.email,
        phone: form.phone,
        companyName: form.companyName,
        companyAddress: form.companyAddress,
        priority: Number(form.priority),
        status: Number(form.status),
        weight: form.weight ? Number(form.weight) : undefined,
        fabricId: form.fabricId ? Number(form.fabricId) : undefined,
        lightSourceId: form.lightSourceId ? Number(form.lightSourceId) : undefined,
        customerMasterId: form.customerMasterId ? Number(form.customerMasterId) : undefined,
        assignedTo: form.assignedTo ? Number(form.assignedTo) : undefined,
        finishingDA: form.finishingDA,
        finishingGSM: form.finishingGSM ? Number(form.finishingGSM) : undefined,
        dcNo: form.dcNo,
        dcDate: form.dcDate ? new Date(form.dcDate).toISOString() : undefined,
        expectedDeliveryDate: form.expectedDeliveryDate ? new Date(form.expectedDeliveryDate).toISOString() : undefined,
        items: lines.map((item, ix) => ({
          id: item.id,
          fabricId: item.fabricId ? Number(item.fabricId) : undefined,
          colorId: item.colorId ? Number(item.colorId) : undefined,
          processRouteIds: JSON.stringify(item.processRouteIds || []),
          finishRouteIds: JSON.stringify(item.finishRouteIds || []),
          pantoneCode: item.pantoneCode || undefined,
          weight: item.weight ? Number(item.weight) : undefined,
          lotStatus: item.lotStatus || 'Pending',
          lineNo: item.lineNo != null ? Number(item.lineNo) : ix + 1,
          status: item.status != null ? Number(item.status) : 0,
          assignedTo: item.assignedTo != null ? Number(item.assignedTo) : undefined,
        })),
      };

      if (form.reason?.trim()) payload.reason = form.reason;
      if (form.remarks?.trim()) payload.remarks = form.remarks;
      if (form.followUpDate) {
        payload.followUpDate = new Date(form.followUpDate).toISOString();
      }

      if (editingEnquiry?.id) {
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
      status: 0,
      fabricId: undefined,
      lightSourceId: undefined,
      assignedTo: undefined,
      reason: '',
      followUpDate: '',
      remarks: '',
      finishingDA: '',
      finishingGSM: undefined,
      dcNo: '',
      dcDate: '',
      expectedDeliveryDate: '',
      items: []
    });
    setEditingEnquiry(null);
    setExistingCustomer(null);
    setActiveColumn(null);
  };

  const populateForm = (e: Enquiry) => {
    setForm({
      customerName: e.customerName || e.customerMaster?.contactPerson || '',
      email: e.email,
      phone: e.phone,
      companyName: e.companyName || e.customerMaster?.customerName || '',
      companyAddress: e.companyAddress || e.customerMaster?.address || '',
      weight: e.weight,
      priority: e.priority,
      status: e.status,
      fabricId: e.fabricId,
      lightSourceId: e.lightSourceId,
      customerMasterId: e.customerMasterId ?? e.customerMaster?.customerId,
      assignedTo: e.assignedTo,
      reason: e.reason || '',
      followUpDate: e.followUpDate ? new Date(e.followUpDate).toISOString().split('T')[0] : '',
      remarks: e.remarks || '',
      finishingDA: e.finishingDA || '',
      finishingGSM: e.finishingGSM,
      dcNo: e.dcNo || '',
      dcDate: e.dcDate ? new Date(e.dcDate).toISOString().split('T')[0] : '',
      expectedDeliveryDate: e.expectedDeliveryDate ? new Date(e.expectedDeliveryDate).toISOString().split('T')[0] : '',
      items: e.items?.map((item, ix) => ({
        ...item,
        lineNo: item.lineNo ?? ix + 1,
        status: item.status ?? e.status ?? 0,
        lotStatus: item.lotStatus || 'Pending',
        assignedTo: item.assignedTo,
        processRouteIds: typeof item.processRouteIds === 'string' ? JSON.parse(item.processRouteIds) : (item.processRouteIds || []),
        finishRouteIds: typeof item.finishRouteIds === 'string' ? JSON.parse(item.finishRouteIds) : (item.finishRouteIds || []),
        pantoneCode: item.pantoneCode || ''
      })) || []
    });
  };

  const openEdit = (e: Enquiry, col?: string) => {
    setEditingEnquiry(JSON.parse(JSON.stringify(e)));
    setActiveColumn(col || null);
    setRestrictedMode(false);
    setItemsCollapsed(true);
    setExpandedItemIdx(null);
    populateForm(e);
  };

  const handleInnerItemClick = (e: Enquiry, item: any, index: number) => {
    setEditingEnquiry(JSON.parse(JSON.stringify(e)));
    setRestrictedMode(true);
    setItemsCollapsed(false);
    setExpandedItemIdx(index);
    window.scrollTo({ top: 0, behavior: 'smooth' });
    populateForm(e);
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
  const enquiryList = Array.isArray(enquiries) ? enquiries : [];
  const visibleEnquiries = enquiryList.filter(
    (e) =>
      e.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
      e.companyName?.toLowerCase().includes(searchQuery.toLowerCase()),
  );

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Enquiry Module' }, { label: 'Management', active: true }]}
        searchPlaceholder="Filter enquiries by client..."
        onSearch={setSearchQuery}
        actions={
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
        <div className={editingEnquiry ? "page-grid" : ""} style={editingEnquiry ? { gridTemplateColumns: '1fr 450px', gap: '16px' } : {}}>
          <div className="table-container enquiry-main-table-wrap">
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
                <div className="erp-table-shell">
                <table className="data-table erp-data-table enquiry-main-table">
                  <thead>
                    <tr>
                      <th style={{ width: 36 }}></th>
                      <th style={{ width: 100 }}>Enquiry ID</th>
                      <th style={{ width: 220 }}>Company / Email</th>
                      <th style={{ width: 90 }}>DC NO</th>
                      <th style={{ width: 90 }}>DC Date</th>
                      <th style={{ width: 100 }}>Exp. Delivery</th>
                      <th style={{ width: 90 }}>Priority</th>
                      <th style={{ width: 110 }}>Created By</th>
                      <th style={{ width: 120 }}>Created At</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visibleEnquiries.length === 0 ? (
                      <tr><td colSpan={9} style={{ textAlign: 'center', padding: '40px' }}>No enquiries found.</td></tr>
                    ) : visibleEnquiries.map((e) => (
                      <Fragment key={e.id}>
                        <tr className={editingEnquiry?.id === e.id ? "active-row" : ""} style={{ cursor: 'default' }}>
                          <td style={{ textAlign: 'center' }}>
                            <button
                              type="button"
                              className="action-btn"
                              style={{
                                padding: '4px',
                                transform: expandedRows.has(e.id!) ? 'rotate(90deg)' : 'none',
                                transition: 'transform 0.2s'
                              }}
                              onClick={(ev) => {
                                ev.stopPropagation();
                                const next = new Set(expandedRows);
                                if (next.has(e.id!)) next.delete(e.id!);
                                else next.add(e.id!);
                                setExpandedRows(next);
                              }}
                            >
                              <ChevronRight size={16} />
                            </button>
                          </td>
                          <td
                            style={{ fontWeight: 600, color: '#1e293b', cursor: canUpdate ? 'pointer' : 'default' }}
                            onClick={() => canUpdate && openEdit(e, 'id')}
                          >
                            ENQ{10000 + (e.id || 0)}
                          </td>
                          <td
                            className={`enquiry-main-cell enquiry-main-cell--company${editingEnquiry?.id === e.id && activeColumn === 'customer' ? ' active-cell' : ''}`}
                            style={{ cursor: canUpdate ? 'pointer' : 'default' }}
                            onClick={() => canUpdate && openEdit(e, 'customer')}
                          >
                            <div className="enquiry-main-company">
                              <Building2 size={12} /> {e.companyName || 'Unknown Company'}
                              {e.selfService ? (
                                <span className="badge badge-info enquiry-main-badge">Customer</span>
                              ) : (
                                <span className="badge badge-pending enquiry-main-badge">Self-Service</span>
                              )}
                            </div>
                            <div className="enquiry-main-email">
                              <Mail size={12} /> {e.email}
                            </div>
                          </td>
                          <td style={{ fontSize: '12px' }}>{e.dcNo || '—'}</td>
                          <td style={{ fontSize: '11px' }}>{e.dcDate ? new Date(e.dcDate).toLocaleDateString('en-GB') : '—'}</td>
                          <td style={{ fontSize: '11px' }}>{e.expectedDeliveryDate ? new Date(e.expectedDeliveryDate).toLocaleDateString('en-GB') : '—'}</td>
                          <td
                            className={editingEnquiry?.id === e.id && activeColumn === 'priority' ? "active-cell" : ""}
                            style={{ cursor: canUpdate ? 'pointer' : 'default' }}
                            onClick={() => canUpdate && openEdit(e, 'priority')}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <div style={{
                                width: '8px', height: '8px', borderRadius: '50%',
                                backgroundColor: e.priority === 3 ? '#ef4444' : e.priority === 2 ? '#f59e0b' : '#10b981'
                              }}></div>
                              <span style={{ fontSize: '13px' }}>{e.priority === 3 ? 'High' : e.priority === 2 ? 'Medium' : 'Low'}</span>
                            </div>
                          </td>
                          <td
                            className={editingEnquiry?.id === e.id && activeColumn === 'created' ? "active-cell" : ""}
                            style={{ cursor: canUpdate ? 'pointer' : 'default' }}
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
                        {expandedRows.has(e.id!) && (
                          <tr className="expanded-row enquiry-expanded-row" style={{ backgroundColor: '#f8fafc' }}>
                            <td colSpan={9} className="enquiry-expanded-cell">
                              <div className="enquiry-expand-panel enquiry-expand-panel--bounded" style={{ overflowX: 'auto', minWidth: 0 }}>
                                <EnquiryLineItemsNestedTable
                                  enquiryNumericId={e.id!}
                                  items={e.items ?? []}
                                  processRoutes={routes}
                                  finishRoutes={finishRoutes}
                                  mode="editable"
                                  onItemClick={(_item, idx) => handleInnerItemClick(e, _item, idx)}
                                  lotOptions={LOT_LINE_OPTIONS}
                                  onPatchLotStatus={handlePatchLotStatus}
                                  labCardStatusByItemId={labCardStatusMap}
                                />
                              </div>
                            </td>
                          </tr>
                        )}
                      </Fragment>
                    ))}
                  </tbody>
                </table>
                </div>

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
            <div
              className="card enquiry-form-panel"
              style={{
                position: 'sticky',
                top: '24px',
                maxHeight: 'calc(100vh - 96px)',
                display: 'flex',
                flexDirection: 'column',
                overflow: 'hidden',
                padding: 0,
              }}
            >
              <div className="form-panel-header enquiry-form-panel__header">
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

              <div className="enquiry-form-panel__body">
                {/* Section 1: Customer & Company */}
                <div style={{ marginBottom: '24px' }}>
                  <h4 style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <UserIcon size={16} /> Customer Profile
                  </h4>
                  <div className="form-group" style={{ position: 'relative' }}>
                    <label className="form-label">Company Name</label>
                    <input
                      className="form-input"
                      placeholder="Search or enter company name"
                      value={form.companyName || ''}
                      onChange={(e) => handleCompanyNameChange(e.target.value)}
                      onBlur={() => setTimeout(() => setShowCompanySuggestions(false), 200)}
                    />
                    {showCompanySuggestions && companySuggestions.length > 0 && (
                      <div className="suggestions-dropdown">
                        {companySuggestions.map((c) => (
                          <div
                            key={c.customerId}
                            className="suggestion-item"
                            onClick={() => selectCustomer(c)}
                            onMouseDown={(e) => e.preventDefault()}
                          >
                            <div style={{ fontWeight: 600, fontSize: '13px' }}>{c.customerName}</div>
                            <div style={{ fontSize: '11px', color: '#6b7280' }}>
                              {[c.contactPerson, c.email].filter(Boolean).join(' · ') || 'No contact details'}
                            </div>
                          </div>
                        ))}
                      </div>
                    )}
                    {existingCustomer && (
                      <div style={{ fontSize: '11px', color: '#059669', marginTop: '4px' }}>
                        Linked to customer master
                      </div>
                    )}
                  </div>
                  <div className="form-group">
                    <label className="form-label">Contact Person Name</label>
                    <input
                      className="form-input"
                      placeholder="Contact person"
                      value={form.customerName || ''}
                      onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    />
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
                    <label className="form-label">Company Address</label>
                    <textarea className="form-input" rows={2} value={form.companyAddress} onChange={(e) => setForm({ ...form, companyAddress: e.target.value })} />
                  </div>

                  {/* Section 1.5: Logistics & Finishing */}
                  <div style={{ marginTop: '24px' }}>
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Truck size={15} /> Logistics & Finishing
                    </h4>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label className="form-label">DC No</label>
                        <input className="form-input" value={form.dcNo} onChange={(e) => setForm({ ...form, dcNo: e.target.value })} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">DC Date</label>
                        <DatePicker value={form.dcDate} onChange={(val) => setForm({ ...form, dcDate: val })} />
                      </div>
                      <div className="form-group" style={{ gridColumn: 'span 2' }}>
                        <label className="form-label">Expected Delivery</label>
                        <DatePicker value={form.expectedDeliveryDate} onChange={(val) => setForm({ ...form, expectedDeliveryDate: val })} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Finishing D/A</label>
                        <input className="form-input" value={form.finishingDA} onChange={(e) => setForm({ ...form, finishingDA: e.target.value })} />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Finishing GSM</label>
                        <input type="number" className="form-input" value={form.finishingGSM} onChange={(e) => setForm({ ...form, finishingGSM: e.target.value ? Number(e.target.value) : undefined })} />
                      </div>
                    </div>
                  </div>
                </div>

                {/* Section 2: Items */}
                <div className="enquiry-form-items-block" style={{ marginBottom: '24px' }}>
                  <div 
                    style={{ 
                      display: 'flex', 
                      justifyContent: 'space-between', 
                      alignItems: 'center', 
                      marginBottom: '10px',
                      cursor: 'pointer' 
                    }}
                    onClick={() => setItemsCollapsed(!itemsCollapsed)}
                  >
                    <h4 style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <Layers size={15} /> Enquiry Items {itemsCollapsed ? <ChevronRight size={14} /> : <ChevronDown size={14} />}
                    </h4>
                    <button 
                      className="btn btn-secondary" 
                      onClick={(e) => { e.stopPropagation(); addItem(); }} 
                      style={{ height: '26px', padding: '0 8px', fontSize: '11px' }}
                    >
                      <Plus size={12} /> Add Item
                    </button>
                  </div>

                  {!itemsCollapsed && (
                    <div className="enquiry-form-items-block__list">
                    {form.items?.map((item, idx) => {
                      const isExpanded = expandedItemIdx === idx;
                      const otherItemsFabricIds = (form.items || [])
                        .filter((_, i) => i !== idx)
                        .map(i => Number(i.fabricId))
                        .filter(Boolean);

                      const fabricName = fabrics.find(f => String(f.fabricId) === String(item.fabricId))?.fabricName || 'No Fabric';
                      const colorName = colors.find(c => String(c.colorMasterId) === String(item.colorId))?.colorName || 'No Color';

                      return (
                        <div key={idx} className={`enquiry-form-item-card ${isExpanded ? 'expanded' : 'collapsed'}`}>
                          <div 
                            className="enquiry-form-item-card__header"
                            style={{ 
                              display: 'flex', 
                              alignItems: 'center', 
                              justifyContent: 'space-between', 
                              padding: '8px 12px',
                              cursor: 'pointer',
                              borderBottom: isExpanded ? '1px solid #e2e8f0' : 'none',
                              backgroundColor: isExpanded ? '#f8fafc' : 'transparent'
                            }}
                            onClick={() => {
                              setExpandedItemIdx(expandedItemIdx === idx ? null : idx);
                            }}
                          >
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flex: 1 }}>
                              <span style={{ fontSize: '11px', fontWeight: 700, color: '#64748b' }}>#{item.lineNo ?? idx + 1}</span>
                              {!isExpanded && (
                                <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                  <span style={{ fontSize: '12px', fontWeight: 600, color: '#1e293b' }}>{fabricName}</span>
                                  <span style={{ color: '#cbd5e1' }}>•</span>
                                  <span style={{ fontSize: '12px', color: '#64748b' }}>{colorName}</span>
                                  {item.weight && (
                                    <>
                                      <span style={{ color: '#cbd5e1' }}>•</span>
                                      <span style={{ fontSize: '12px', color: '#64748b' }}>{item.weight} kg</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <button 
                                type="button" 
                                onClick={(e) => { e.stopPropagation(); removeItem(idx); }} 
                                className="action-btn text-error" 
                                style={{ padding: '4px' }}
                              >
                                <Trash2 size={14} />
                              </button>
                              {isExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                            </div>
                          </div>

                          {isExpanded && (
                            <div className="enquiry-form-item-card__grid" style={{ padding: '12px' }}>
                              <div style={{ gridColumn: 'span 2', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, marginBottom: 4 }}>
                                <span style={{ fontSize: 11, fontWeight: 700, color: '#64748b' }}>
                                  Details
                                  {editingEnquiry?.id ? (
                                    <span style={{ marginLeft: 8, color: '#0f172a' }}>
                                      ENQ{10000 + editingEnquiry.id}-{item.lineNo ?? idx + 1}
                                    </span>
                                  ) : null}
                                </span>
                              </div>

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
                                <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}>Weight (kg)</label>
                                <input type="number" className="form-input" style={{ padding: '4px 8px', height: '32px', fontSize: '12px' }} value={item.weight || ''} onChange={(e) => updateItem(idx, 'weight', e.target.value)} />
                              </div>

                              {!restrictedMode && (
                                <>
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
                                  <div style={{ gridColumn: 'span 2' }}>
                                    <label style={{ fontSize: '10px', fontWeight: 600, color: '#64748b' }}>Assigned to</label>
                                    <Select
                                      value={item.assignedTo ? String(item.assignedTo) : ''}
                                      onValueChange={(val) =>
                                        updateItem(idx, 'assignedTo', val === '' ? undefined : Number(val))
                                      }
                                      className="h-8 text-[12px]"
                                      placeholder="Unassigned"
                                      options={[
                                        { value: '', label: '— Unassigned —' },
                                        ...assignableUsers.map((u) => ({ value: String(u.id), label: u.username })),
                                      ]}
                                    />
                                  </div>
                                </>
                              )}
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
                                  <div className="enquiry-form-route-chips">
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
                                  <div className="enquiry-form-route-chips enquiry-form-route-chips--finish">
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
                          )}
                        </div>
                      );
                    })}
                    </div>
                  )}
                </div>

                {/* Section 3: Configuration */}
                <div style={{ marginBottom: '20px' }}>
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


                  {(form.items || []).some((it) => it.status === 2) && (
                    <div className="form-group">
                      <label className="form-label">Follow-up Date <span style={{ color: 'red' }}>*</span></label>
                      <DatePicker value={form.followUpDate || ''} onChange={(val) => setForm({ ...form, followUpDate: val })} />
                    </div>
                  )}
                  {(form.items || []).some((it) => it.status === 1 || it.status === 2 || it.status === 12) && (
                    <div className="form-group">
                      <label className="form-label">Remarks <span style={{ color: 'red' }}>*</span></label>
                      <textarea className="form-input" value={form.remarks || ''} onChange={(e) => setForm({ ...form, remarks: e.target.value })} rows={2} />
                    </div>
                  )}
                </div>

              </div>

              <div className="enquiry-form-panel__footer">
                <button className="btn btn-secondary btn-full" onClick={() => setEditingEnquiry(null)}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit} disabled={!canUpdate && !!editingEnquiry.id}>
                  {editingEnquiry.id ? 'Update Record' : 'Create Record'}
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
    </>
  );
}
