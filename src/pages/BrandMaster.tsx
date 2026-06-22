import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { brandService } from '../services/api';
import type { BrandMaster as BrandType } from '../types/types';
import { Pencil, Trash2, Tag, Plus, Info, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const brandColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function BrandMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [brands, setBrands] = useState<BrandType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<BrandType | null>(null);
  const [form, setForm] = useState({ brandName: '', brandCode: '' });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ brandName: '', brandCode: '' }); setEditing(null); setIsCreating(false); };

  const fetchBrands = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { brandName: { ilike: `%${searchQuery}%` } },
          { brandCode: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        brandService.getAll({ 
          where: whereClause,
          order: ['brandName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE 
        }),
        brandService.count(whereClause),
      ]);
      setBrands(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch brands');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchBrands(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchBrands]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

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
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Brand Master', active: true },
        ]}
        searchPlaceholder="Filter brands..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Tag size={14} /> {totalCount} Brands
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Brand
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className={editing || isCreating ? 'page-grid' : ''} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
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
                ) : brands.length === 0 ? (
                  <tr><td colSpan={4} className="empty-state"><p>{searchQuery ? 'No brands match your search.' : 'No brands found. Add your first brand.'}</p></td></tr>
                ) : brands.map((b, i) => (
                  <tr key={b.brandId} className={editing?.brandId === b.brandId ? 'active-row' : ''}>
                    <td className="master-name-cell">
                      <span className="master-name-inner">
                        <span className="master-name-dot" style={{ background: brandColors[i % brandColors.length] }} />
                        <span style={{ fontWeight: 600 }}>{b.brandName}</span>
                      </span>
                    </td>
                    <td>{b.brandCode || '-'}</td>
                    <td>
                      <span
                        className={`badge ${b.isActive !== false ? 'badge-success' : 'badge-danger'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? 'Click to toggle status' : ''}
                        onClick={() => canUpdate && handleToggleActive(b)}
                      >
                        {b.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button type="button" className="action-btn" title="Edit" onClick={() => openEdit(b)}><Pencil size={14} /></button>}
                          {canDelete && <button type="button" className="action-btn danger" title="Delete" onClick={() => b.brandId && handleDelete(b.brandId)}><Trash2 size={14} /></button>}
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
                  <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
                    <ChevronLeft size={14} />
                  </button>
                  <button type="button" disabled={page >= Math.ceil(totalCount / PAGE_SIZE) - 1} onClick={() => setPage(page + 1)}>
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
          </div>

          {(editing || isCreating) && (
            <div className="card" style={{ position: 'sticky', top: '24px', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', padding: '24px' }}>
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title">{editing ? 'Edit Brand' : 'Create Brand'}</h3>
                  <span className="form-panel-header__subtitle">Chemical and dye categorization</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Brand Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Archroma, Huntsman" value={form.brandName} onChange={(e) => setForm({ ...form, brandName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Brand Code</label>
                  <input className="form-input" placeholder="e.g. ARC, HTS" value={form.brandCode} onChange={(e) => setForm({ ...form, brandCode: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button type="button" className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button type="button" className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Brand
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
