import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { lightSourceService } from '../services/api';
import type { LightSourceMaster as LightSourceType } from '../types/types';
import { Pencil, Trash2, Sun, Plus, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const lightColors = ['#fbc02d', '#f57f17', '#e65100', '#7b1fa2', '#1565c0', '#2e7d32', '#c62828'];

export default function LightSourceMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [lightSources, setLightSources] = useState<LightSourceType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<LightSourceType | null>(null);
  const [form, setForm] = useState({ lightSourceName: '', description: '' });
  const { hasPermission } = useAuth();

  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ lightSourceName: '', description: '' }); setEditing(null); setIsCreating(false); };

  const fetchLightSources = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { lightSourceName: { ilike: `%${searchQuery}%` } },
          { description: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        lightSourceService.getAll({ 
          where: whereClause,
          order: ['lightSourceName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE
        }),
        lightSourceService.count(whereClause),
      ]);
      setLightSources(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch light sources');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchLightSources(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchLightSources]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.lightSourceName.trim()) {
      addToast('error', 'Light source name is required');
      return;
    }
    try {
      const payload = {
        lightSourceName: form.lightSourceName.trim(),
        description: form.description.trim(),
        isActive: true,
      };
      if (editing && editing.lightSourceId) {
        await lightSourceService.patch(editing.lightSourceId, payload);
        addToast('success', 'Light source updated successfully');
      } else {
        await lightSourceService.create(payload);
        addToast('success', 'Light source created successfully');
      }
      resetForm();
      fetchLightSources();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save light source');
    }
  };

  const handleToggleActive = async (item: LightSourceType) => {
    if (!item.lightSourceId) return;
    try {
      await lightSourceService.patch(item.lightSourceId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchLightSources();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this light source?')) return;
    try {
      await lightSourceService.delete(id);
      addToast('success', 'Light source deleted');
      fetchLightSources();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (ls: LightSourceType) => {
    setEditing(ls);
    setForm({
      lightSourceName: ls.lightSourceName || '',
      description: ls.description || '',
    });
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Light Source Master', active: true },
        ]}
        searchPlaceholder="Filter light sources..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Sun size={14} /> {totalCount} Light Sources
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Light Source
              </button>
            )}
          </>
        }
      />
      <div className="page-content">


        <div className={editing || isCreating ? "page-grid" : ""} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
          <div className="table-container">
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Light Sources</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Total {totalCount} standard light sources
                </span>
              </div>
            </div>

            <table className="data-table">
              <thead>
                <tr>
                  <th>Light Source Name</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4}><LoadingSpinner /></td></tr>
                ) : lightSources.length === 0 ? (
                  <tr><td colSpan={4} className="empty-state"><p>{searchQuery ? 'No light sources match your search.' : 'No light sources found. Add your first light source.'}</p></td></tr>
                ) : lightSources.map((ls, i) => (
                  <tr key={ls.lightSourceId} className={editing?.lightSourceId === ls.lightSourceId ? "active-row" : ""}>
                    <td className="master-name-cell">
                      <span className="master-name-inner">
                        <span className="master-name-dot" style={{ background: lightColors[i % lightColors.length] }} />
                        <span style={{ fontWeight: 600 }}>{ls.lightSourceName}</span>
                      </span>
                    </td>
                    <td>{ls.description || '-'}</td>
                    <td>
                      <span
                        className={`badge ${ls.isActive !== false ? 'badge-success' : 'badge-danger'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? "Click to toggle status" : ""}
                        onClick={() => canUpdate && handleToggleActive(ls)}
                      >
                        {ls.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(ls)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => ls.lightSourceId && handleDelete(ls.lightSourceId)}><Trash2 size={14} /></button>}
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
                  <h3 className="form-panel-header__title">{editing ? 'Edit Light Source' : 'Create Light Source'}</h3>
                  <span className="form-panel-header__subtitle">Define standard light source</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Light Source Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. D65, TL84, CWF" value={form.lightSourceName} onChange={(e) => setForm({ ...form, lightSourceName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea
                    className="form-input"
                    placeholder="Additional details about the light source"
                    style={{ minHeight: '100px', resize: 'vertical' }}
                    value={form.description}
                    onChange={(e) => setForm({ ...form, description: e.target.value })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Light Source
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
