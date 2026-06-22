import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { finishRouteService } from '../services/api';
import type { FinishRoute } from '../types/types';
import { Pencil, Trash2, Route, Plus, Info, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const routeColors = ['#1a3a6b', '#2c5aa0', '#1565c0', '#0277bd', '#00838f', '#00695c'];

export default function FinishRouteMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [routes, setRoutes] = useState<FinishRoute[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<FinishRoute | null>(null);
  const [form, setForm] = useState({ routeName: '', description: '', rate: '' as string | number });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { 
    setForm({ routeName: '', description: '', rate: '' }); 
    setEditing(null); 
    setIsCreating(false);
  };

  const fetchRoutes = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { routeName: { ilike: `%${searchQuery}%` } },
          { description: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        finishRouteService.getAll({ 
          where: whereClause,
          order: ['routeName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE 
        }),
        finishRouteService.count(whereClause),
      ]);
      setRoutes(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch routes');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchRoutes(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchRoutes]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.routeName.trim()) {
      addToast('error', 'Route name is required');
      return;
    }
    try {
      const payload = {
        routeName: form.routeName.trim(),
        description: form.description.trim(),
        rate: Number(form.rate),
        isActive: true,
      };
      if (editing && editing.routeId) {
        await finishRouteService.patch(editing.routeId, payload);
        addToast('success', 'Finish route updated successfully');
      } else {
        await finishRouteService.create(payload);
        addToast('success', 'Finish route created successfully');
      }
      resetForm();
      fetchRoutes();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save route');
    }
  };

  const handleToggleActive = async (item: FinishRoute) => {
    if (!item.routeId) return;
    try {
      await finishRouteService.patch(item.routeId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchRoutes();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this finish route?')) return;
    try {
      await finishRouteService.delete(id);
      addToast('success', 'Finish route deleted');
      fetchRoutes();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (r: FinishRoute) => {
    setEditing(r);
    setForm({
      routeName: r.routeName || '',
      description: r.description || '',
      rate: r.rate ?? '',
    });
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Finish Route Master', active: true },
        ]}
        searchPlaceholder="Filter routes..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Route size={14} /> {totalCount} Routes
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Route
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
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>Finish Routes</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Total {totalCount} defined finish routes
                </span>
              </div>
            </div>

            <table className="data-table">
              <thead>
                <tr>
                  <th>Route Name</th>
                  <th>Description</th>
                  <th>Rate (₹)</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={5}><LoadingSpinner /></td></tr>
                ) : routes.length === 0 ? (
                  <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No routes match your search.' : 'No routes found. Add your first finish route.'}</p></td></tr>
                ) : routes.map((r, i) => (
                  <tr key={r.routeId} className={editing?.routeId === r.routeId ? "active-row" : ""}>
                    <td className="master-name-cell">
                      <span className="master-name-inner">
                        <span className="master-name-dot" style={{ background: routeColors[i % routeColors.length] }} />
                        <span style={{ fontWeight: 600 }}>{r.routeName}</span>
                      </span>
                    </td>
                    <td>{r.description || '—'}</td>
                    <td style={{ fontWeight: 600, color: 'var(--color-primary)' }}>₹{Number(r.rate || 0).toFixed(2)}</td>
                    <td>
                      <span
                        className={`badge ${r.isActive !== false ? 'badge-success' : 'badge-danger'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? "Click to toggle status" : ""}
                        onClick={() => canUpdate && handleToggleActive(r)}
                      >
                        {r.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(r)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => r.routeId && handleDelete(r.routeId)}><Trash2 size={14} /></button>}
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
                  <h3 className="form-panel-header__title">{editing ? 'Edit Finish Route' : 'Create Finish Route'}</h3>
                  <span className="form-panel-header__subtitle">Define finish details and standard rates</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Route Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Compacting, Stentering, Raising" value={form.routeName} onChange={(e) => setForm({ ...form, routeName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description</label>
                  <textarea className="form-input" placeholder="Enter finish details..." value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} rows={3} />
                </div>
                <div className="form-group">
                  <label className="form-label">Standard Rate (per unit)</label>
                  <input 
                    type="number" 
                    className="form-input" 
                    placeholder="0.00" 
                    value={form.rate} 
                    onChange={(e) => setForm({ ...form, rate: e.target.value })} 
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Route
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
