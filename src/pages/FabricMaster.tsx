import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { fabricService } from '../services/api';
import type { FabricMaster as FabricType } from '../types/types';
import { Pencil, Trash2, Layers, Plus, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const fabricColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function FabricMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [fabrics, setFabrics] = useState<FabricType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<FabricType | null>(null);
  const [form, setForm] = useState({ fabricName: '', description: '' });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ fabricName: '', description: '' }); setEditing(null); setIsCreating(false); };

  const fetchFabrics = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { fabricName: { ilike: `%${searchQuery}%` } },
          { description: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        fabricService.getAll({ 
          where: whereClause,
          order: ['fabricName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE
        }),
        fabricService.count(whereClause),
      ]);
      setFabrics(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch fabrics');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchFabrics(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchFabrics]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.fabricName.trim()) {
      addToast('error', 'Fabric name is required');
      return;
    }
    try {
      const payload = {
        fabricName: form.fabricName.trim(),
        description: form.description.trim(),
        isActive: true,
      };
      if (editing && editing.fabricId) {
        await fabricService.patch(editing.fabricId, payload);
        addToast('success', 'Fabric updated successfully');
      } else {
        await fabricService.create(payload);
        addToast('success', 'Fabric created successfully');
      }
      resetForm();
      fetchFabrics();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save fabric');
    }
  };

  const handleToggleActive = async (item: FabricType) => {
    if (!item.fabricId) return;
    try {
      await fabricService.patch(item.fabricId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchFabrics();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this fabric?')) return;
    try {
      await fabricService.delete(id);
      addToast('success', 'Fabric deleted');
      fetchFabrics();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (f: FabricType) => {
    setEditing(f);
    setForm({
      fabricName: f.fabricName || '',
      description: f.description || '',
    });
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Fabric Master', active: true },
        ]}
        searchPlaceholder="Filter fabrics..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Layers size={14} /> {totalCount} Fabrics
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Fabric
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
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Fabric Masters</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Total {totalCount} registered fabrics
                </span>
              </div>
            </div>

            <table className="data-table">
              <thead>
                <tr>
                  <th>Fabric Name</th>
                  <th>Description</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={4}><LoadingSpinner /></td></tr>
                ) : fabrics.length === 0 ? (
                  <tr><td colSpan={4} className="empty-state"><p>{searchQuery ? 'No fabrics match your search.' : 'No fabrics found. Add your first fabric.'}</p></td></tr>
                ) : fabrics.map((f, i) => (
                  <tr key={f.fabricId} className={editing?.fabricId === f.fabricId ? "active-row" : ""}>
                    <td className="master-name-cell">
                      <span className="master-name-inner">
                        <span className="master-name-dot" style={{ background: fabricColors[i % fabricColors.length] }} />
                        <span style={{ fontWeight: 600 }}>{f.fabricName}</span>
                      </span>
                    </td>
                    <td>{f.description || '-'}</td>
                    <td>
                      <span
                        className={`badge ${f.isActive !== false ? 'badge-success' : 'badge-danger'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? "Click to toggle status" : ""}
                        onClick={() => canUpdate && handleToggleActive(f)}
                      >
                        {f.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(f)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => f.fabricId && handleDelete(f.fabricId)}><Trash2 size={14} /></button>}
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
                  <h3 className="form-panel-header__title">{editing ? 'Edit Fabric' : 'Create Fabric'}</h3>
                  <span className="form-panel-header__subtitle">Define fabric details</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Fabric Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Cotton, Polyester, Blend" value={form.fabricName} onChange={(e) => setForm({ ...form, fabricName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea 
                    className="form-input" 
                    placeholder="Additional details about the fabric" 
                    style={{ minHeight: '100px', resize: 'vertical' }}
                    value={form.description} 
                    onChange={(e) => setForm({ ...form, description: e.target.value })} 
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Fabric
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
