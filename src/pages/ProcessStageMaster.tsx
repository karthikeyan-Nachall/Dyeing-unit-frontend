import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { processStageService } from '../services/api';
import type { ProcessStageMaster as ProcessStageType } from '../types/types';
import { Pencil, Trash2, ListOrdered, Plus, Info } from 'lucide-react';

const stageColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function ProcessStageMaster() {
  const { addToast } = useToast();
  const [stages, setStages] = useState<ProcessStageType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ProcessStageType | null>(null);
  const [form, setForm] = useState({ stageName: '', description: '' });

  const resetForm = () => { setForm({ stageName: '', description: '' }); setEditing(null); };

  const fetchStages = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count] = await Promise.all([
        processStageService.getAll({ order: ['stageName ASC'] }),
        processStageService.count(),
      ]);
      setStages(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch process stages');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchStages(); }, [fetchStages]);

  const handleSubmit = async () => {
    if (!form.stageName.trim()) {
      addToast('error', 'Stage name is required');
      return;
    }
    try {
      const payload: Partial<ProcessStageType> = {
        stageName: form.stageName,
        description: form.description,
      };
      if (editing && editing.stageId) {
        await processStageService.patch(editing.stageId, payload);
        addToast('success', 'Process stage updated successfully');
      } else {
        await processStageService.create(payload as ProcessStageType);
        addToast('success', 'Process stage created successfully');
      }
      setModalOpen(false);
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
    });
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredStages = stages.filter((s) =>
    s.stageName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    s.description?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Process Stage Master', active: true }]}
        searchPlaceholder="Filter stages..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className="page-title">Process Stage Master</h1>
            <p className="page-subtitle">Manage process workflows and sequencing parameters.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <ListOrdered size={14} /> {totalCount} Items
            </span>
            <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus size={16} /> New Stage
            </button>
          </div>
        </div>

        {/* Stages Table */}
        <div className="table-container">
          <div className="table-header">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Process Stages</h3>
              <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                {searchQuery ? `Showing ${filteredStages.length} results` : `Total ${totalCount} records found`}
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
              ) : filteredStages.length === 0 ? (
                <tr><td colSpan={3} className="empty-state"><p>{searchQuery ? 'No stages match your search.' : 'No stages found. Add your first process stage.'}</p></td></tr>
              ) : filteredStages.map((s, i) => (
                <tr key={s.stageId}>
                  <td style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: stageColors[i % stageColors.length], flexShrink: 0 }} />
                    <span style={{ fontWeight: 600 }}>{s.stageName}</span>
                  </td>
                  <td>{s.description || '—'}</td>
                  <td>
                    <div className="action-btns">
                      <button className="action-btn" title="Edit" onClick={() => openEdit(s)}><Pencil /></button>
                      <button className="action-btn danger" title="Delete" onClick={() => s.stageId && handleDelete(s.stageId)}><Trash2 /></button>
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
        title={editing ? 'Edit Stage' : 'Add New Stage'}
        subtitle="Configure workflow process properties"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Discard</button>
            <button className="btn btn-primary" onClick={handleSubmit}>Confirm {editing ? 'Update' : 'Add'}</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Stage Name</label>
          <input className="form-input" placeholder="e.g. Scouring, Bleaching" value={form.stageName} onChange={(e) => setForm({ ...form, stageName: e.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label">Description (Optional)</label>
          <input className="form-input" placeholder="e.g. Initial wash to remove impurities" value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} />
        </div>
        <div className="info-card">
          <Info size={16} />
          <span>Adding a new process stage will allow labs and formulas to integrate this step sequentially in the master workflow.</span>
        </div>
      </Modal>
    </>
  );
}
