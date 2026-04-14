import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { customerService } from '../services/api';
import type { CustomerMaster as CustomerType } from '../types/types';
import { Pencil, Trash2, Users, ChevronLeft, ChevronRight } from 'lucide-react';

const PAGE_SIZE = 8;

export default function CustomerMaster() {
  const { addToast } = useToast();
  const [customers, setCustomers] = useState<CustomerType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editingCustomer, setEditingCustomer] = useState<CustomerType | null>(null);

  /* form state */
  const [form, setForm] = useState({
    customerName: '',
    contactPerson: '',
    phone: '',
    email: '',
    address: '',
  });

  const resetForm = () => {
    setForm({ customerName: '', contactPerson: '', phone: '', email: '', address: '' });
    setEditingCustomer(null);
  };

  const fetchCustomers = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count] = await Promise.all([
        customerService.getAll({ limit: PAGE_SIZE, skip: page * PAGE_SIZE, order: ['customerName ASC'] }),
        customerService.count(),
      ]);
      setCustomers(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch customers');
    } finally {
      setLoading(false);
    }
  }, [page, addToast]);

  useEffect(() => { fetchCustomers(); }, [fetchCustomers]);

  const handleSubmit = async () => {
    if (!form.customerName.trim()) {
      addToast('error', 'Customer name is required');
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
      setModalOpen(false);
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
      email: c.email || '',
      address: c.address || '',
    });
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredCustomers = customers.filter((c) =>
    c.customerName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.contactPerson?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.email?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Customer Master', active: true }]}
        searchPlaceholder="Filter customers..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '24px' }}>
          <div>
            <h1 className="page-title">Customer Master</h1>
            <p className="page-subtitle">Register new dyeing partners and manage enterprise relations.</p>
          </div>
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>

            <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
              <Users size={18} /> Add New Customer
            </button>
          </div>
        </div>

        <div className="page-grid" style={{ gridTemplateColumns: '1fr' }}>
          {/* Main Content Area */}
          <div>
            {/* Table */}
            <div className="table-container">
              <div className="table-header">
                <div>
                  <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Existing Client Portfolio</h3>
                  <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                    {searchQuery ? `Showing ${filteredCustomers.length} results for "${searchQuery}"` : `Total ${totalCount} records found`}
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
                      {filteredCustomers.length === 0 ? (
                        <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No customers match your search.' : 'No customers found. Create your first customer above.'}</p></td></tr>
                      ) : filteredCustomers.map((c) => (
                        <tr key={c.customerId}>
                          <td>
                            <div style={{ fontWeight: 600 }}>{c.customerName}</div>
                            {c.address && <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{c.address}</div>}
                          </td>
                          <td>{c.contactPerson || '—'}</td>
                          <td>{c.email || '—'}</td>
                          <td>
                            <span 
                              className={`badge ${c.isActive !== false ? 'badge-verified' : 'badge-pending'} cursor-pointer hover:opacity-80`}
                              title="Click to toggle status"
                              onClick={() => handleToggleActive(c)}
                            >
                              {c.isActive !== false ? 'VERIFIED' : 'INACTIVE'}
                            </span>
                          </td>
                          <td>
                            <div className="action-btns">
                              <button className="action-btn" title="Edit" onClick={() => openEdit(c)}><Pencil /></button>
                              <button className="action-btn danger" title="Delete" onClick={() => c.customerId && handleDelete(c.customerId)}><Trash2 /></button>
                            </div>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                  {!searchQuery && (
                    <div className="table-pagination">
                      <span className="table-pagination-info">
                        Showing {page * PAGE_SIZE + 1} - {Math.min((page + 1) * PAGE_SIZE, totalCount)} of {totalCount} clients
                      </span>
                      <div className="table-pagination-btns">
                        <button disabled={page === 0} onClick={() => setPage(page - 1)}><ChevronLeft size={14} /></button>
                        {Array.from({ length: Math.min(totalPages, 5) }, (_, i) => (
                          <button key={i} className={page === i ? 'active' : ''} onClick={() => setPage(i)}>{i + 1}</button>
                        ))}
                        <button disabled={page >= totalPages - 1} onClick={() => setPage(page + 1)}><ChevronRight size={14} /></button>
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Create/Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); resetForm(); }}
        title={editingCustomer ? 'Edit Customer' : 'Create New Customer'}
        subtitle="Industrial Client Onboarding"
        darkHeader
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit}>Save Customer</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Customer Name</label>
          <input className="form-input" placeholder="Enter Legal Company Name" value={form.customerName} onChange={(e) => setForm({ ...form, customerName: e.target.value })} />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Contact Number</label>
            <input className="form-input" placeholder="+91 XXXX-XXXXXX" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} />
          </div>
          <div className="form-group">
            <label className="form-label">Email</label>
            <input className="form-input" placeholder="official@company.com" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} />
          </div>
        </div>
        <div className="form-group">
          <label className="form-label">Address Details</label>
          <textarea className="form-input" placeholder="Full factory or office address..." value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label">Person Name</label>
          <input className="form-input" placeholder="Manager or Representative Name" value={form.contactPerson} onChange={(e) => setForm({ ...form, contactPerson: e.target.value })} />
        </div>
      </Modal>
    </>
  );
}
