import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { brandService } from '../services/api';
import type { BrandMaster as BrandType } from '../types/types';
import { Pencil, Trash2, Tag, Plus, Info } from 'lucide-react';

const brandColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function BrandMaster() {
  const { addToast } = useToast();
  const [brands, setBrands] = useState<BrandType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<BrandType | null>(null);
  const [form, setForm] = useState({ brandName: '', brandCode: '' });

  const resetForm = () => { setForm({ brandName: '', brandCode: '' }); setEditing(null); };

  const fetchBrands = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count] = await Promise.all([
        brandService.getAll({ order: ['brandName ASC'] }),
        brandService.count(),
      ]);
      setBrands(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch brands');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchBrands(); }, [fetchBrands]);

  const handleSubmit = async () => {
    if (!form.brandName.trim()) {
      addToast('error', 'Brand name is required');
      return;
    }
    try {
      const payload = {
        brandName: form.brandName.trim(),
        brandCode: form.brandCode.trim(),
        isActive: true,
      };
      if (editing && editing.brandId) {
        await brandService.patch(editing.brandId, payload);
        addToast('success', 'Brand updated successfully');
      } else {
        await brandService.create(payload);
        addToast('success', 'Brand created successfully');
      }
      setModalOpen(false);
      resetForm();
      fetchBrands();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save brand');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.brandId) return;
    try {
      await brandService.patch(item.brandId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchBrands();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this brand? This might affect chemicals and dyes linked to it.')) return;
    try {
      await brandService.delete(id);
      addToast('success', 'Brand deleted');
      fetchBrands();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (b: BrandType) => {
    setEditing(b);
    setForm({
      brandName: b.brandName || '',
      brandCode: b.brandCode || '',
    });
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredBrands = brands.filter((b) =>
    b.brandName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    b.brandCode?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Brand Master', active: true }]}
        searchPlaceholder="Filter brands..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className="page-title">Brand Master</h1>
            <p className="page-subtitle">Manage chemical and dye manufacturers/brands.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Tag size={14} /> {totalCount} Brands
            </span>
            <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus size={16} /> New Brand
            </button>
          </div>
        </div>

        {/* Brand Table */}
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Brand Name</th>
                <th>Brand Code</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={4}><LoadingSpinner /></td></tr>
              ) : filteredBrands.length === 0 ? (
                <tr><td colSpan={4} className="empty-state"><p>{searchQuery ? 'No brands match your search.' : 'No brands found. Add your first brand.'}</p></td></tr>
              ) : filteredBrands.map((b, i) => (
                <tr key={b.brandId}>
                  <td style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: brandColors[i % brandColors.length], flexShrink: 0 }} />
                    <span style={{ fontWeight: 600 }}>{b.brandName}</span>
                  </td>
                  <td>{b.brandCode || '-'}</td>
                  <td>
                    <span
                      className={`badge ${b.isActive !== false ? 'badge-success' : 'badge-danger'} cursor-pointer hover:opacity-80`}
                      title="Click to toggle status"
                      onClick={() => handleToggleActive(b)}
                    >
                      {b.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="action-btns">
                      <button className="action-btn" title="Edit" onClick={() => openEdit(b)}><Pencil /></button>
                      <button className="action-btn danger" title="Delete" onClick={() => b.brandId && handleDelete(b.brandId)}><Trash2 /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); resetForm(); }}
        title={editing ? 'Edit Brand' : 'Add New Brand'}
        subtitle="Define brand details for chemical and dye categorization"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Discard</button>
            <button className="btn btn-primary" onClick={handleSubmit}>Confirm {editing ? 'Update' : 'Add'}</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Brand Name</label>
          <input className="form-input" placeholder="e.g. Archroma, Huntsman" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label">Brand Code</label>
          <input className="form-input" placeholder="e.g. ARC, HTS" value={form.brandCode} onChange={(e) => setForm({ ...form, brandCode: e.target.value })} />
        </div>

      </Modal>
    </>
  );
}
