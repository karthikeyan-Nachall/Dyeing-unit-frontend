import { useEffect, useState, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { mlrService, colorService } from '../services/api';
import type { MlrMaster as LabType, ColorMaster } from '../types/types';
import { Pencil, Trash2, TestTubes, Plus, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { Select } from "../components/ui/select";


import { useAuth } from '../contexts/AuthContext';

export default function LabMasterPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [labs, setLabs] = useState<LabType[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<LabType | null>(null);
  const [form, setForm] = useState({ mlrName: '', mlrCode: '', colorMasterId: '' });
  const { hasPermission } = useAuth();

  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ mlrName: '', mlrCode: '', colorMasterId: '' }); setEditing(null); setIsCreating(false); };

  const fetchLabs = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { mlrName: { ilike: `%${searchQuery}%` } },
          { mlrCode: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count, cols] = await Promise.all([
        mlrService.getAll({ 
          where: whereClause,
          order: ['mlrName ASC'], 
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
          include: ['colorMaster'] 
        }),
        mlrService.count(whereClause),
        colorService.getAll(),
      ]);
      setLabs(data);
      setTotalCount(count);
      setColors(cols.filter(c => c.isActive !== false));
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch labs');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchLabs(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchLabs]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.mlrName.trim()) {
      addToast('error', 'MLR name is required');
      return;
    }
    try {
      const payload = {
        mlrName: form.mlrName,
        mlrCode: form.mlrCode,
        colorMasterId: form.colorMasterId ? Number(form.colorMasterId) : undefined,
        isActive: true,
      };
      if (editing && editing.id) {
        await mlrService.patch(editing.id, payload);
        addToast('success', 'Lab updated successfully');
      } else {
        await mlrService.create(payload);
        addToast('success', 'Lab registered successfully');
      }
      resetForm();
      fetchLabs();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save lab');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.id) return;
    try {
      await mlrService.patch(item.id, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchLabs();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this lab?')) return;
    try {
      await mlrService.delete(id);
      addToast('success', 'Lab deleted');
      fetchLabs();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (l: LabType) => {
    setEditing(l);
    setForm({
      mlrName: l.mlrName || '',
      mlrCode: l.mlrCode || '',
      colorMasterId: l.colorMasterId ? String(l.colorMasterId) : '',
    });
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Lab Master', active: true },
        ]}
        searchPlaceholder="Filter labs..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <TestTubes size={14} /> {totalCount} Labs
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Lab Entry
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <StatCard label="Total Labs" value={totalCount} icon={<TestTubes />} />
          <StatCard label="Active Batches" value={labs.filter(l => l.isActive).length || totalCount} icon={<span style={{ fontSize: '18px' }}>🔬</span>} />
          <StatCard label="Linked Colors" value={new Set(labs.map(l => l.colorMasterId).filter(Boolean)).size || 0} icon={<span style={{ fontSize: '18px' }}>🎨</span>} />
        </div>

        <div className={editing || isCreating ? "page-grid" : ""} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
          <div className="table-container">
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Lab Entries</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {searchQuery ? `Showing ${labs.length} results` : `Total ${totalCount} records found`}
                </span>
              </div>
            </div>
            {loading ? (
              <LoadingSpinner />
            ) : (
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Lab Code</th>
                    <th>Lab Name</th>
                    <th>Color</th>
                    <th>Status</th>
                    <th>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {labs.length === 0 ? (
                    <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No labs match your search.' : 'No lab entries found. Create your first lab entry.'}</p></td></tr>
                  ) : labs.map((l) => {
                    const colorName = l.colorMaster?.colorName || colors.find(c => c.colorMasterId === l.colorMasterId)?.colorName || '—';
                    return (
                      <tr key={l.id} className={editing?.id === l.id ? "active-row" : ""}>
                        <td style={{ fontWeight: 600 }}>{l.mlrCode || '—'}</td>
                        <td>{l.mlrName}</td>
                        <td>
                          <span className="badge badge-processing">{colorName}</span>
                        </td>
                        <td>
                          <span 
                            className={`badge ${l.isActive !== false ? 'badge-success' : 'badge-warning'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                            title={canUpdate ? "Click to toggle status" : ""}
                            onClick={() => canUpdate && handleToggleActive(l)}
                          >
                            {l.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                          </span>
                        </td>
                        <td>
                          {(canUpdate || canDelete) && (
                            <div className="action-btns">
                              {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(l)}><Pencil size={14} /></button>}
                              {canDelete && <button className="action-btn danger" title="Delete" onClick={() => l.id && handleDelete(l.id)}><Trash2 size={14} /></button>}
                            </div>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            )}
            
            {!loading && Math.ceil(totalCount / PAGE_SIZE) > 1 && (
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
                  <h3 className="form-panel-header__title">{editing ? 'Edit Lab Entry' : 'Create Lab Entry'}</h3>
                  <span className="form-panel-header__subtitle">Manage lab formulations and color recipes</span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetForm} aria-label="Close panel">
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">MLR Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Lab Formula BB-01" value={form.mlrName} onChange={(e) => setForm({ ...form, mlrName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">MLR Code</label>
                  <input className="form-input" placeholder="LAB-2024-004" value={form.mlrCode} onChange={(e) => setForm({ ...form, mlrCode: e.target.value })} />
                </div>
                 <div className="form-group">
                   <label className="form-label">Color</label>
                    <Select
                      value={form.colorMasterId ? String(form.colorMasterId) : ""}
                      onValueChange={(val) => setForm({ ...form, colorMasterId: String(val) })}

                      placeholder="Select Color"
                      options={colors.map((c) => ({ value: String(c.colorMasterId), label: c.colorName }))}
                    />

                 </div>

              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Lab Entry
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
