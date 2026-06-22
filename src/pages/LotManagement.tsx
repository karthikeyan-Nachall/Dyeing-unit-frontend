import { useState, useEffect, useCallback, Fragment, useMemo } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { Select } from "../components/ui/select";
import {
  lotService,
  enquiryService,
  customerService,
  orderService,
  mlrService,
} from '../services/api';
import {
  Lot,
  Enquiry,
  CustomerMaster,
  Order,
  MlrMaster,
  LOT_STATUS_OPTIONS,
  LOT_FROM_OPTIONS,
  LOT_IN_REMARKS_OPTIONS,
  ENQUIRY_STATUS
} from '../types/types';
import {
  Plus, Search, Filter,
  Building2, Calendar,
  ChevronLeft, ChevronRight,
  ExternalLink, X, Scale, Info,
  Package, User as UserIcon, MessageSquare,
  Check, FileText, Beaker,
  AlertCircle
} from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PAGE_SIZE = 8;

export default function LotManagement() {
  const { addToast } = useToast();
  const { hasPermission } = useAuth();

  /* Permissions */
  const canRead = hasPermission('Masters', 'read'); 
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');

  const getStatusBadgeClass = (status?: string) => {
    switch (status) {
      case 'Lot In': return 'badge-success';
      case 'Lot Out': return 'badge-warning';
      case 'Lot Not Received': return 'badge-error';
      default: return 'badge-info';
    }
  };

  /* Data State */
  const [lots, setLots] = useState<Lot[]>([]);
  const [orderNoByItemId, setOrderNoByItemId] = useState<Record<number, string>>({});
  const [loading, setLoading] = useState(true);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [searchQuery, setSearchQuery] = useState('');

  /* Masters for dropdowns */
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);

  /* UI State */
  const [selectedLot, setSelectedLot] = useState<Lot | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [form, setForm] = useState<Partial<Lot>>({
    lotStatus: 'Lot In',
    lotFrom: 'Knitting',
    remarks: 'Lot Received With Quotation',
    inwardWeight: 0,
    handledBy: ''
  });

  const fetchLots = useCallback(async () => {
    setLoading(true);
    try {
      const skip = page * PAGE_SIZE;
      const [data, count] = await Promise.all([
        lotService.getAll({
          limit: PAGE_SIZE,
          skip,
          order: ['createdAt DESC'],
          include: [
            { relation: 'enquiry' },
            { relation: 'enquiryItem' },
            { relation: 'customer' },
            { relation: 'quotation' },
            { relation: 'mlr' },
            { relation: 'assignee' }
          ]
        }),
        lotService.count()
      ]);
      setLots(data);
      setTotalCount(count);

      const itemIds = [...new Set(data.map((l) => l.enquiryItemId).filter(Boolean))] as number[];
      if (itemIds.length) {
        const orders = await orderService.getAll({
          where: {
            and: [
              { enquiryItemId: { inq: itemIds } },
              { orderType: 'ORDER' },
            ],
          },
          fields: { orderNo: true, enquiryItemId: true },
        }).catch(() => []);
        const map: Record<number, string> = {};
        (Array.isArray(orders) ? orders : []).forEach((o) => {
          const iid = Number(o.enquiryItemId);
          if (iid && o.orderNo) map[iid] = o.orderNo;
        });
        setOrderNoByItemId(map);
      } else {
        setOrderNoByItemId({});
      }
    } catch (err: any) {
      addToast('error', err.message || 'Failed to fetch lots');
    } finally {
      setLoading(false);
    }
  }, [page, addToast]);

  const loadMasters = useCallback(async () => {
    try {
      const [enqRes, custRes] = await Promise.all([
        enquiryService.getAll({ include: [{ relation: 'customerMaster' }, { relation: 'items', scope: { include: [{ relation: 'fabric' }, { relation: 'color' }] } }] }),
        customerService.getAll({ fields: { customerId: true, customerName: true } }),
      ]);
      setEnquiries(enqRes);
      setCustomers(custRes);
    } catch (err) {
      console.error('Failed to load masters:', err);
    }
  }, []);

  useEffect(() => {
    fetchLots();
    loadMasters();
  }, [fetchLots, loadMasters]);

  const getNextDcNo = () => {
    if (lots.length === 0) return 'LOT-DC10001';

    const dcNums = lots
      .map((l) => {
        const match = l.inwardDcNumber?.match(/LOT-DC(\d+)/);
        return match ? parseInt(match[1], 10) : null;
      })
      .filter((n): n is number => n !== null);

    if (dcNums.length === 0) return 'LOT-DC10001';

    const maxNum = Math.max(...dcNums);
    return `LOT-DC${(maxNum + 1).toString().padStart(5, '0')}`;
  };

  const handleEnquiryChange = (enqIdStr: string) => {
    const enqId = Number(enqIdStr);
    const selectedEnq = enquiries.find(e => e.id === enqId);
    
    if (selectedEnq) {
      setForm(prev => ({
        ...prev,
        enquiryId: enqId,
        customerId: selectedEnq.customerMasterId || prev.customerId
      }));
    } else {
      setForm(prev => ({ ...prev, enquiryId: undefined, enquiryItemId: undefined }));
    }
  };

  const selectedEnquiryItems = useMemo(() => {
    if (!form.enquiryId) return [];
    const enq = enquiries.find(e => e.id === form.enquiryId);
    return enq?.items || [];
  }, [form.enquiryId, enquiries]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload: any = { ...form };
      
      // Clean up numeric fields to avoid VALIDATION_FAILED
      const numericFields = ['enquiryId', 'enquiryItemId', 'customerId', 'quotationId', 'mlrId', 'inwardWeight'];
      numericFields.forEach(field => {
        const val = payload[field];
        if (val === '' || val === null || val === undefined) {
          delete payload[field];
        } else {
          const n = Number(val);
          if (!isNaN(n)) {
            payload[field] = n;
          } else {
            delete payload[field];
          }
        }
      });

      // Handle inwardDcNumber
      if (payload.inwardDcNumber === null || payload.inwardDcNumber === undefined) {
        delete payload.inwardDcNumber;
      }

      if (selectedLot?.id) {
        await lotService.patch(selectedLot.id, payload);
        addToast('success', 'Lot updated successfully');
      } else {
        await lotService.create(payload);
        addToast('success', 'Lot created successfully');
      }
      setShowForm(false);
      setSelectedLot(null);
      fetchLots();
    } catch (err: any) {
      addToast('error', err.message || 'Action failed');
    }
  };

  const openEdit = (lot: Lot) => {
    setSelectedLot(lot);
    setForm({
      enquiryId: lot.enquiryId,
      enquiryItemId: lot.enquiryItemId,
      customerId: lot.customerId,
      quotationId: lot.quotationId,
      mlrId: lot.mlrId,
      lotStatus: lot.lotStatus,
      lotFrom: lot.lotFrom,
      remarks: lot.remarks,
      inwardDcNumber: lot.inwardDcNumber,
      inwardWeight: lot.inwardWeight,
      handledBy: lot.handledBy || ''
    });
    setShowForm(true);
  };

  if (!canRead) {
    return (
      <div className="page-content center-flex">
        <AlertCircle size={48} className="text-muted mb-4" />
        <h2>Access Denied</h2>
        <p>You do not have permission to view lot management.</p>
      </div>
    );
  }

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Production' }, { label: 'Lot Management', active: true }]}
        searchPlaceholder="Search DC Number or Company..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-info" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Package size={14} /> {totalCount} Total Lots
            </span>
            {canCreate && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  setSelectedLot(null);
                  setForm({ 
                    lotStatus: 'Lot In', 
                    lotFrom: 'Knitting', 
                    remarks: 'Lot Received With Quotation', 
                    inwardWeight: 0,
                    inwardDcNumber: getNextDcNo(),
                    handledBy: ''
                  });
                  setShowForm(true);
                }}
              >
                <Plus size={18} /> New Lot
              </button>
            )}
          </>
        }
      />

      <div className="page-content">
        <div className={showForm || selectedLot ? "page-grid" : ""} style={(showForm || selectedLot) ? { gridTemplateColumns: '1fr 450px', gap: '16px' } : {}}>
          
          <div className="table-container" style={{ borderRadius: '12px', border: '1px solid #e2e8f0', backgroundColor: 'white' }}>
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Lot Tracking Queue</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Manage inward and outward lot operations
                </span>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner />
            ) : (
              <>
                <div className="erp-table-shell">
                  <table className="data-table erp-data-table" style={{ width: '100%', minWidth: '1280px' }}>
                    <thead>
                      <tr>
                        <th>Enquiry ID</th>
                        <th>Sub ID</th>
                        <th>Order ID</th>
                        <th>Company Name</th>
                        <th>Lot Status</th>
                        <th>Inward DC</th>
                        <th style={{ textAlign: 'right' }}>Total (kg)</th>
                        <th style={{ textAlign: 'right' }}>Used (kg)</th>
                        <th style={{ textAlign: 'right' }}>Remaining (kg)</th>
                        <th>From</th>
                        <th>Handled By</th>
                        <th>Created At</th>
                        <th style={{ width: '80px' }}></th>
                      </tr>
                    </thead>
                    <tbody>
                      {lots.length === 0 ? (
                        <tr><td colSpan={13} style={{ textAlign: 'center', padding: '40px' }}>No lot records found.</td></tr>
                      ) : lots.filter(l => 
                          l.inwardDcNumber?.toLowerCase().includes(searchQuery.toLowerCase()) || 
                          l.customer?.customerName?.toLowerCase().includes(searchQuery.toLowerCase())
                        ).map((l) => {
                          const subRef = l.enquiryId && l.enquiryItem?.lineNo != null
                            ? `ENQ${10000 + l.enquiryId}-${l.enquiryItem.lineNo}`
                            : l.enquiryItemId
                              ? `Item #${l.enquiryItemId}`
                              : '—';
                          const orderNo = l.enquiryItemId ? orderNoByItemId[l.enquiryItemId] : undefined;
                          return (
                        <tr key={l.id} className={selectedLot?.id === l.id ? "active-row" : ""} onClick={() => { setSelectedLot(l); setShowForm(false); }}>
                          <td style={{ fontWeight: 600 }}>{l.enquiryId ? `ENQ${10000 + l.enquiryId}` : '—'}</td>
                          <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>{subRef}</td>
                          <td>{orderNo || '—'}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Building2 size={12} className="text-slate-400" />
                              {l.customer?.customerName || (l.enquiry?.companyName) || 'Unknown'}
                            </div>
                          </td>
                          <td>
                            <span className={`badge ${getStatusBadgeClass(l.lotStatus)}`}>
                              {l.lotStatus}
                            </span>
                          </td>
                          <td style={{ fontFamily: 'monospace', fontWeight: 500 }}>{l.inwardDcNumber || '—'}</td>
                          <td style={{ textAlign: 'right', fontWeight: 600 }}>
                            {l.inwardWeight ? `${l.inwardWeight}` : '—'}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 600, color: '#d97706' }}>
                            {l.usedLot != null ? `${l.usedLot}` : '0'}
                          </td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--color-primary)' }}>
                            {l.inwardWeight != null
                              ? `${Math.max(0, Number(l.inwardWeight) - Number(l.usedLot ?? 0)).toFixed(2)}`
                              : '—'}
                          </td>
                          <td>{l.lotFrom}</td>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
                              <UserIcon size={12} className="text-slate-400" />
                              {l.handledBy || '—'}
                            </div>
                          </td>
                          <td style={{ fontSize: '11px', color: '#64748b' }}>
                            {new Date(l.createdAt || '').toLocaleDateString('en-GB', { day: '2-digit', month: 'short' })}
                          </td>
                          <td style={{ textAlign: 'right' }}>
                            <button className="action-btn" onClick={(e) => { e.stopPropagation(); openEdit(l); }}>
                              <ExternalLink size={14} />
                            </button>
                          </td>
                        </tr>
                          );
                        })}
                    </tbody>
                  </table>
                </div>

                {totalPages > 1 && (
                  <div className="table-pagination">
                    <span className="table-pagination-info">Page {page + 1} of {totalPages}</span>
                    <div className="table-pagination-btns">
                      <button disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /></button>
                      <button disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}><ChevronRight size={14} /></button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {(showForm || selectedLot) && (
            <div className="card lot-form-panel" style={{ position: 'sticky', top: '24px', maxHeight: 'calc(100vh - 96px)', display: 'flex', flexDirection: 'column', overflow: 'hidden', padding: 0 }}>
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title">
                    {showForm ? (selectedLot ? 'Edit Lot Record' : 'New Inward Lot') : 'Lot Details'}
                  </h3>
                  <span className="form-panel-header__subtitle">
                    {selectedLot ? `Lot ID: #${selectedLot.id}` : 'Inward/Outward workflow'}
                  </span>
                </div>
                <button type="button" className="action-btn" onClick={() => { setShowForm(false); setSelectedLot(null); }}>
                  <X size={20} />
                </button>
              </div>

              <div className="enquiry-form-panel__body" style={{ flex: 1, overflowY: 'auto', padding: '24px' }}>
                {showForm ? (
                  <form id="lot-form" onSubmit={handleSubmit}>
                    <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label className="form-label">Lot Status</label>
                        <Select
                          value={form.lotStatus}
                          onValueChange={(val) => setForm({ ...form, lotStatus: val })}
                          options={LOT_STATUS_OPTIONS}
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">Lot From</label>
                        <Select
                          value={form.lotFrom}
                          onValueChange={(val) => setForm({ ...form, lotFrom: val })}
                          options={LOT_FROM_OPTIONS}
                        />
                      </div>
                    </div>

                    {form.lotStatus === 'Lot In' && (
                      <div className="form-group mt-4">
                        <label className="form-label">Lot In Remarks</label>
                        <Select
                          value={form.remarks}
                          onValueChange={(val) => setForm({ ...form, remarks: val })}
                          options={LOT_IN_REMARKS_OPTIONS}
                        />
                      </div>
                    )}

                    <div className="form-grid mt-4" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px' }}>
                      <div className="form-group">
                        <label className="form-label">Inward Weight (kg)</label>
                        <input
                          type="number"
                          step="0.01"
                          className="form-input"
                          value={form.inwardWeight || ''}
                          onChange={(e) => setForm({ ...form, inwardWeight: Number(e.target.value) })}
                          placeholder="0.00"
                        />
                      </div>
                      <div className="form-group">
                        <label className="form-label">User Handled By</label>
                        <input
                          className="form-input"
                          value={form.handledBy || ''}
                          onChange={(e) => setForm({ ...form, handledBy: e.target.value })}
                          placeholder="Enter name..."
                        />
                      </div>
                    </div>

                    <div className="form-group mt-4">
                      <label className="form-label">Link to Enquiry (Auto Customer)</label>
                      <Select
                        value={String(form.enquiryId || '')}
                        onValueChange={handleEnquiryChange}
                        options={[
                          { value: '', label: 'None' },
                          ...enquiries.map(e => ({ value: String(e.id), label: `ENQ${10000 + (e.id || 0)} - ${e.companyName}` }))
                        ]}
                      />
                    </div>

                    {form.enquiryId && selectedEnquiryItems.length > 0 && (
                      <div className="form-group mt-4">
                        <label className="form-label">Specific Enquiry Item</label>
                        <Select
                          value={String(form.enquiryItemId || '')}
                          onValueChange={(val) => setForm({ ...form, enquiryItemId: Number(val) })}
                          options={[
                            { value: '', label: 'Select Item' },
                            ...selectedEnquiryItems.map(item => ({
                              value: String(item.id),
                              label: `${item.fabric?.fabricName || 'Fabric'} - ${item.color?.colorName || 'Color'} (${item.weight || 0} kg)`
                            }))
                          ]}
                        />
                      </div>
                    )}

                    <div className="form-group mt-4">
                      <label className="form-label">Link to Customer (Optional)</label>
                      <Select
                        value={String(form.customerId || '')}
                        onValueChange={(val) => setForm({ ...form, customerId: Number(val) })}
                        options={[
                          { value: '', label: 'Select Customer' },
                          ...customers.map(c => ({ value: String(c.customerId), label: c.customerName }))
                        ]}
                      />
                    </div>

                    <div className="form-actions mt-8" style={{ display: 'flex', gap: '12px', borderTop: '1px solid #e2e8f0', paddingTop: '20px' }}>
                      <button type="submit" className="btn btn-primary" style={{ flex: 1 }}>
                        {selectedLot ? 'Update Lot' : 'Register Lot'}
                      </button>
                      <button type="button" className="btn btn-outline" style={{ flex: 1 }} onClick={() => setShowForm(false)}>
                        Cancel
                      </button>
                    </div>
                  </form>
                ) : (
                  <div className="lot-details-view">
                    <div className="detail-section">
                      <h4 className="detail-section-title"><Info size={14} /> Basic Information</h4>
                      <div className="detail-grid">
                        <div className="detail-item">
                          <label>Lot Status</label>
                          <span className={`badge ${getStatusBadgeClass(selectedLot?.lotStatus)}`}>{selectedLot?.lotStatus}</span>
                        </div>
                        <div className="detail-item">
                          <label>Origin</label>
                          <span>{selectedLot?.lotFrom}</span>
                        </div>
                        <div className="detail-item">
                          <label>DC Number</label>
                          <span style={{ fontWeight: 600 }}>{selectedLot?.inwardDcNumber || '—'}</span>
                        </div>
                        <div className="detail-item">
                          <label>Weight</label>
                          <span style={{ fontWeight: 700, color: 'var(--color-primary)' }}>{selectedLot?.inwardWeight} kg</span>
                        </div>
                      </div>
                    </div>

                    <div className="detail-section mt-6">
                      <h4 className="detail-section-title"><Building2 size={14} /> Linkages</h4>
                      <div className="detail-list">
                        <div className="detail-list-item">
                          <MessageSquare size={14} className="text-slate-400" />
                          <div>
                            <div className="label">Enquiry</div>
                            <div className="val">{selectedLot?.enquiryId ? `ENQ${10000 + selectedLot.enquiryId}` : 'No enquiry linked'}</div>
                          </div>
                        </div>
                        <div className="detail-list-item">
                          <Building2 size={14} className="text-slate-400" />
                          <div>
                            <div className="label">Customer</div>
                            <div className="val">{selectedLot?.customer?.customerName || selectedLot?.enquiry?.companyName || 'Not linked'}</div>
                          </div>
                        </div>
                        <div className="detail-list-item">
                          <UserIcon size={14} className="text-slate-400" />
                          <div>
                            <div className="label">Handled By</div>
                            <div className="val">{selectedLot?.handledBy || '—'}</div>
                          </div>
                        </div>
                      </div>
                    </div>

                    {selectedLot?.remarks && (
                      <div className="detail-section mt-6">
                        <h4 className="detail-section-title"><Check size={14} /> Process Notes</h4>
                        <div style={{ backgroundColor: '#f0f9ff', padding: '12px', borderRadius: '8px', border: '1px solid #bae6fd', fontSize: '13px', color: '#0369a1' }}>
                          {selectedLot.remarks}
                        </div>
                      </div>
                    )}

                    <div className="form-actions mt-8">
                      <button className="btn btn-outline w-full" onClick={() => openEdit(selectedLot!)}>
                        Edit Lot Record
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <style dangerouslySetInnerHTML={{ __html: `
        .detail-section-title {
          font-size: 12px;
          text-transform: uppercase;
          letter-spacing: 0.5px;
          color: #64748b;
          font-weight: 700;
          display: flex;
          align-items: center;
          gap: 6px;
          margin-bottom: 12px;
          border-bottom: 1px solid #f1f5f9;
          padding-bottom: 8px;
        }
        .detail-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 16px;
        }
        .detail-item label {
          display: block;
          font-size: 11px;
          color: #94a3b8;
          margin-bottom: 4px;
        }
        .detail-item span {
          font-size: 14px;
          font-weight: 500;
          color: #1e293b;
        }
        .detail-list {
          display: flex;
          flex-direction: column;
          gap: 12px;
        }
        .detail-list-item {
          display: flex;
          align-items: flex-start;
          gap: 12px;
          padding: 10px;
          background: #f8fafc;
          border-radius: 8px;
          border: 1px solid #e2e8f0;
        }
        .detail-list-item .label {
          font-size: 10px;
          text-transform: uppercase;
          color: #94a3b8;
          font-weight: 600;
        }
        .detail-list-item .val {
          font-size: 13px;
          color: #334155;
          font-weight: 500;
        }
        .lot-form-panel {
          background: white;
          border-left: 1px solid #e2e8f0;
          box-shadow: -4px 0 16px rgba(0,0,0,0.05);
          animation: slideIn 0.3s ease-out;
        }
        @keyframes slideIn {
          from { transform: translateX(100%); }
          to { transform: translateX(0); }
        }
      `}} />
    </>
  );
}
