import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { processStageService } from '../services/api';
import type { ProcessStageMaster as ProcessStageType } from '../types/types';
import { Pencil, Trash2, ListOrdered, Plus, Info, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const stageColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function ProcessStageMaster() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [stages, setStages] = useState<ProcessStageType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<ProcessStageType | null>(null);
  const [form, setForm] = useState({ stageName: '', description: '', stageOrder: 0 });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ stageName: '', description: '', stageOrder: stages.length + 1 }); setEditing(null); setIsCreating(false); };

  const fetchStages = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { stageName: { ilike: `%${searchQuery}%` } },
          { description: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count] = await Promise.all([
        processStageService.getAll({ 
          where: whereClause,
          order: ['stageName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE 
        }),
        processStageService.count(whereClause),
      ]);
      setStages(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch process stages');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchStages(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchStages]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.stageName.trim()) {
      addToast('error', 'Stage name is required');
      return;
    }
    try {
      const payload: Partial<ProcessStageType> = {
        stageName: form.stageName,
        description: form.description,
        stageOrder: Number(form.stageOrder),
      };
      if (editing && editing.stageId) {
        await processStageService.patch(editing.stageId, payload);
        addToast('success', 'Process stage updated successfully');
      } else {
        await processStageService.create(payload as ProcessStageType);
        addToast('success', 'Process stage created successfully');
      }
      resetForm();
      fetchStages();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save process stage');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.stageId) return;
    try {
      await processStageService.patch(item.stageId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchStages();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this process stage?')) return;
    try {
      await processStageService.delete(id);
      addToast('success', 'Process stage deleted');
      fetchStages();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (s: ProcessStageType) => {
    setEditing(s);
    setForm({
      stageName: s.stageName || '',
      description: s.description || '',
      stageOrder: s.stageOrder || 0,
    });
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'MLR Stage Master', active: true },
        ]}
        searchPlaceholder="Filter stages..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <ListOrdered size={14} /> {totalCount} Items
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Stage
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className={editing || isCreating ? "page-grid" : ""} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
          {/* Stages Table */}
          <div className="table-container">
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Stages</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {searchQuery ? `Showing ${stages.length} results` : `Total ${totalCount} records found`}
                </span>
              </div>
            </div>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Stage Name</th>
                  <th>Description</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr><td colSpan={3}><LoadingSpinner /></td></tr>
                ) : stages.length === 0 ? (
                  <tr><td colSpan={3} className="empty-state"><p>{searchQuery ? 'No stages match your search.' : 'No stages found. Add your first process stage.'}</p></td></tr>
                ) : stages.map((s, i) => (
                  <tr key={s.stageId} className={editing?.stageId === s.stageId ? "active-row" : ""}>
                    <td className="master-name-cell">
                      <span className="master-name-inner">
                        <span className="master-name-dot" style={{ background: stageColors[i % stageColors.length] }} />
                        <span style={{ fontWeight: 600 }}>{s.stageName}</span>
                      </span>
                    </td>
                    <td>{s.description || '—'}</td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(s)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => s.stageId && handleDelete(s.stageId)}><Trash2 size={14} /></button>}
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
                  <h3 className="form-panel-header__title">{editing ? 'Edit Stage' : 'Add New Stage'}</h3>
                  <span className="form-panel-header__subtitle">Configure workflow process properties</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Stage Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Scouring, Bleaching" value={form.stageName} onChange={(e) => setForm({ ...form, stageName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Description (Optional)</label>
                  <input className="form-input" placeholder="e.g. Initial wash to remove impurities" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Discard</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  Confirm {editing ? 'Update' : 'Add'}
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
