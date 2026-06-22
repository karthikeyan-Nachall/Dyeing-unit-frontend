import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { customerService } from '../services/api';
import type { CustomerMaster as CustomerType } from '../types/types';
import { Pencil, Trash2, Users, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const PAGE_SIZE = 8;

export default function CustomerMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerType | null>(null);
  const { hasPermission } = useAuth();

  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');

  /* form state */
  const [form, setForm] = useState({
    customerName: '',
    contactPerson: '',
    phone: '',
    altPhone: '', // NEW
    email: '',
    address: '',
  });

  const resetForm = () => {
    setForm({ customerName: '', contactPerson: '', phone: '', altPhone: '', email: '', address: '' });
    setEditingCustomer(null);
    setIsCreating(false);
  };

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { customerName: { ilike: `%${searchQuery}%` } },
          { contactPerson: { ilike: `%${searchQuery}%` } },
          { email: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        customerService.getAll({ 
          where: whereClause,
          limit: PAGE_SIZE, 
          skip: page * PAGE_SIZE, 
          order: ['customerName ASC'] 
        }),
        customerService.count(whereClause),
      ]);
      setCustomers(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch customers');
    } finally {
      setLoading(false);
    }
  }, [page, addToast, searchQuery]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchCustomers(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchCustomers]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.customerName.trim()) {
      addToast('error', 'Customer name is required');
      return;
    }
    if (!form.email.trim()) {
      addToast('error', 'Email address is required');
      return;
    }
    try {
      if (editingCustomer && editingCustomer.customerId) {
        await customerService.patch(editingCustomer.customerId, form);
        addToast('success', 'Customer updated successfully');
      } else {
        await customerService.create({ ...form, isActive: true });
        addToast('success', 'Customer created successfully');
      }
      resetForm();
      resetForm();
      fetchCustomers();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save customer');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.customerId) return;
    try {
      await customerService.patch(item.customerId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchCustomers();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this customer?')) return;
    try {
      await customerService.delete(id);
      addToast('success', 'Customer deleted');
      fetchCustomers();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (c: CustomerType) => {
    setEditingCustomer(c);
    setForm({
      customerName: c.customerName || '',
      contactPerson: c.contactPerson || '',
      phone: c.phone || '',
      altPhone: c.altPhone || '', // NEW
      email: c.email || '',
      address: c.address || '',
    });
    setIsCreating(false);
  };



  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Customer Master', active: true },
        ]}
        searchPlaceholder="Filter customers..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Users size={14} /> {totalCount} Customers
            </span>
            {!editingCustomer && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Users size={18} /> Add New Customer
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className={editingCustomer || isCreating ? "page-grid" : ""} style={editingCustomer || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
          {/* Main Content Area */}
          <div className="table-container">
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Existing Client Portfolio</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {searchQuery ? `Showing ${customers.length} results` : `Total ${totalCount} records found`}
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
                      <th>Client Name</th>
                      <th>Contact Person</th>
                      <th>Email</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {customers.length === 0 ? (
                      <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No customers match your search.' : 'No customers found. Create your first customer above.'}</p></td></tr>
                    ) : customers.map((c) => (
                      <tr key={c.customerId} className={editingCustomer?.customerId === c.customerId ? "active-row" : ""}>
                        <td>
                          <div style={{ fontWeight: 600 }}>{c.customerName}</div>
                          {c.address && <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{c.address}</div>}
                        </td>
                        <td>{c.contactPerson || '—'}</td>
                        <td>{c.email || '—'}</td>
                        <td>
                          <span 
                            className={`badge ${c.isActive !== false ? 'badge-verified' : 'badge-pending'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                            title={canUpdate ? "Click to toggle status" : ""}
                            onClick={() => canUpdate && handleToggleActive(c)}
                          >
                            {c.isActive !== false ? 'VERIFIED' : 'INACTIVE'}
                          </span>
                        </td>
                        <td>
                          {(canUpdate || canDelete) && (
                            <div className="action-btns">
                              {canUpdate && (
                                <button className="action-btn" title="Edit" onClick={() => openEdit(c)}>
                                  <Pencil size={16} />
                                </button>
                              )}
                              {canDelete && (
                                <button className="action-btn danger" title="Delete" onClick={() => c.customerId && handleDelete(c.customerId)}>
                                  <Trash2 size={16} />
                                </button>
                              )}
                            </div>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
                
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
              </>
            )}
          </div>

          {/* Edit/Create Panel */}
          {(editingCustomer || isCreating) && (
            <div className="card" style={{ position: 'sticky', top: '24px', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', padding: '24px' }}>
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title">{editingCustomer ? 'Edit Customer' : 'Create Customer'}</h3>
                  <span className="form-panel-header__subtitle">Industrial client onboarding</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Customer Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="Enter Legal Company Name" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} />
                </div>
                <div className="form-row" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                  <div className="form-group">
                    <label className="form-label">Contact Number</label>
                    <input className="form-input" placeholder="+91 XXXX-XXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Alt Phone</label>
                    <input className="form-input" placeholder="+91 XXXX-XXXXXX" value={form.altPhone} onChange={(e) => setForm({ ...form, altPhone: e.target.value })} />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Email Address <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="official@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Address Details</label>
                  <textarea className="form-input" placeholder="Full factory or office address..." value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} rows={3} />
                </div>
                <div className="form-group">
                  <label className="form-label">Person Name</label>
                  <input className="form-input" placeholder="Manager or Representative Name" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editingCustomer ? 'Update' : 'Save'} Customer
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
