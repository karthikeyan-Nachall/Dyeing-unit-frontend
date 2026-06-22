import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { colorService } from '../services/api';
import type { ColorMaster as ColorType } from '../types/types';
import { Pencil, Trash2, Palette, Plus, Info, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Select } from "../components/ui/select";



const categoryColors: Record<string, string> = {
  Light: '#42a5f5',
  Medium: '#66bb6a',
  Dark: '#5c6bc0',
  Bright: '#ef5350',
  Neutral: '#9e9e9e',
};

export default function ColorMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [colors, setColors] = useState<ColorType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<ColorType | null>(null);
  const [form, setForm] = useState({ colorName: '', colorCode: '', colorCategory: '' });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ colorName: '', colorCode: '', colorCategory: '' }); setEditing(null); setIsCreating(false); };

  const fetchColors = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { colorName: { ilike: `%${searchQuery}%` } },
          { colorCode: { ilike: `%${searchQuery}%` } },
          { colorCategory: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        colorService.getAll({ 
          where: whereClause,
          order: ['colorName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
          include: [{ relation: 'mlrMasters' }]
        }),
        colorService.count(whereClause),
      ]);
      setColors(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch colors');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchColors(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchColors]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.colorName.trim()) {
      addToast('error', 'Color name is required');
      return;
    }
    try {
      const payload = {
        colorName: form.colorName,
        colorCode: form.colorCode,
        colorCategory: form.colorCategory,
        isActive: true,
      };
      if (editing && editing.colorMasterId) {
        await colorService.patch(editing.colorMasterId, payload);
        addToast('success', 'Color updated successfully');
      } else {
        await colorService.create(payload);
        addToast('success', 'Color registered successfully');
      }
      resetForm();
      fetchColors();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save color');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.colorMasterId) return;
    try {
      await colorService.patch(item.colorMasterId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchColors();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this color?')) return;
    try {
      await colorService.delete(id);
      addToast('success', 'Color deleted');
      fetchColors();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (c: ColorType) => {
    setEditing(c);
    setForm({ colorName: c.colorName || '', colorCode: c.colorCode || '', colorCategory: c.colorCategory || '' });
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Color Master', active: true },
        ]}
        searchPlaceholder="Filter colors..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Palette size={14} /> {totalCount} Colors
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> Register New Color
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div
          className="stats-row stats-row--compact color-master-stats"
          style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}
        >
          <StatCard label="Active Colors" value={totalCount} icon={<Palette />} />
          <StatCard label="Categories" value={new Set(colors.map(c => c.colorCategory).filter(Boolean)).size || 0} icon={<span style={{ fontSize: '18px' }}>🎨</span>} />
          <StatCard label="With Lab Formulas" value={colors.filter(c => c.mlrMasters && c.mlrMasters.length > 0).length || '—'} icon={<span style={{ fontSize: '18px' }}>🧪</span>} />
        </div>

        <div className={editing || isCreating ? "page-grid" : ""} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
          <div className="table-container">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Color Code</th>
                  <th>Color Name</th>
                  <th>Category</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5}><LoadingSpinner /></td></tr>
                ) : colors.length === 0 ? (
                  <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No colors match your search.' : 'No colors found. Register your first color.'}</p></td></tr>
                ) : colors.map((c) => (
                  <tr key={c.colorMasterId} className={editing?.colorMasterId === c.colorMasterId ? "active-row" : ""}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                        <div style={{
                          width: '28px', height: '28px', borderRadius: '6px',
                          background: categoryColors[c.colorCategory || ''] || '#1a3a6b',
                          flexShrink: 0,
                        }} />
                        <span style={{ fontWeight: 600, fontSize: '13px' }}>{c.colorCode || '—'}</span>
                      </div>
                    </td>
                    <td style={{ fontWeight: 600 }}>{c.colorName}</td>
                    <td>{c.colorCategory || '—'}</td>
                    <td>
                      <span 
                        className={`badge ${c.isActive !== false ? 'badge-success' : 'badge-warning'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? "Click to toggle status" : ""}
                        onClick={() => canUpdate && handleToggleActive(c)}
                      >
                        {c.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(c)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => c.colorMasterId && handleDelete(c.colorMasterId)}><Trash2 size={14} /></button>}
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
          </div>

          {/* Create/Edit Panel */}
          {(editing || isCreating) && (
            <div className="card" style={{ position: 'sticky', top: '24px', maxHeight: 'calc(100vh - 48px)', overflowY: 'auto', padding: '24px' }}>
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title" style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <Palette size={20} className="form-panel-header__icon" aria-hidden />
                    {editing ? 'Edit Color' : 'Add New Color'}
                  </h3>
                  <span className="form-panel-header__subtitle">Industrial color naming and codes</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Color Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Cobalt Prime #405" value={form.colorName} onChange={(e) => setForm({ ...form, colorName: e.target.value })} />
                  <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px', display: 'block' }}>
                    Use the standard industrial naming convention: [Pigment] [Grade] [Batch]
                  </span>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Color Code</label>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '6px', background: form.colorCode || '#003D9B', flexShrink: 0 }} />
                      <input className="form-input" placeholder="#003D9B" value={form.colorCode} onChange={(e) => setForm({ ...form, colorCode: e.target.value })} />
                    </div>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Category</label>
                    <Select
                      value={form.colorCategory}
                      onValueChange={(val) => setForm({ ...form, colorCategory: String(val) })}

                      placeholder="Select category"
                      options={[
                        { value: 'Light', label: 'Light' },
                        { value: 'Medium', label: 'Medium' },
                        { value: 'Dark', label: 'Dark' },
                        { value: 'Bright', label: 'Bright' },
                        { value: 'Neutral', label: 'Neutral' }
                      ]}
                    />

                  </div>

                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Confirm Registration'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
