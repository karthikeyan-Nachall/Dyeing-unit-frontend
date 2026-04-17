import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { mlrService, colorService } from '../services/api';
import type { MlrMaster as LabType, ColorMaster } from '../types/types';
import { Pencil, Trash2, TestTubes, Plus } from 'lucide-react';

export default function LabMasterPage() {
  const { addToast } = useToast();
  const [labs, setLabs] = useState<LabType[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<LabType | null>(null);
  const [form, setForm] = useState({ mlrName: '', mlrCode: '', colorMasterId: '' });

  const resetForm = () => { setForm({ mlrName: '', mlrCode: '', colorMasterId: '' }); setEditing(null); };

  const fetchLabs = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count, cols] = await Promise.all([
        mlrService.getAll({ order: ['mlrName ASC'], include: ['colorMaster'] }),
        mlrService.count(),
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
  }, [addToast]);

  useEffect(() => { fetchLabs(); }, [fetchLabs]);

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
      setModalOpen(false);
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
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredLabs = labs.filter((l) =>
    l.mlrName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    l.mlrCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    (l.colorMaster?.colorName || colors.find(c => c.colorMasterId === l.colorMasterId)?.colorName || '').toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Lab Master', active: true }]}
        searchPlaceholder="Filter labs..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className="page-title">Lab Master</h1>
            <p className="page-subtitle">Manage lab formulations and color recipes for production.</p>
          </div>
          <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
            <Plus size={16} /> New Lab Entry
          </button>
        </div>

        <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <StatCard label="Total Labs" value={totalCount} icon={<TestTubes />} />
          <StatCard label="Active Batches" value={labs.filter(l => l.isActive).length || totalCount} icon={<span style={{ fontSize: '18px' }}>🔬</span>} />
          <StatCard label="Linked Colors" value={new Set(labs.map(l => l.colorMasterId).filter(Boolean)).size || 0} icon={<span style={{ fontSize: '18px' }}>🎨</span>} />
        </div>

        <div className="table-container">
          <div className="table-header">
            <div>
              <h3 style={{ fontSize: '16px', fontWeight: 700 }}>Lab Entries</h3>
              <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                {searchQuery ? `Showing ${filteredLabs.length} results` : `Total ${totalCount} records found`}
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
                  <th>Description</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredLabs.length === 0 ? (
                  <tr><td colSpan={6} className="empty-state"><p>{searchQuery ? 'No labs match your search.' : 'No lab entries found. Create your first lab entry.'}</p></td></tr>
                ) : filteredLabs.map((l) => {
                  const colorName = l.colorMaster?.colorName || colors.find(c => c.colorMasterId === l.colorMasterId)?.colorName || '—';
                  return (
                    <tr key={l.id}>
                      <td style={{ fontWeight: 600 }}>{l.mlrCode || '—'}</td>
                      <td>{l.mlrName}</td>
                      <td>
                        <span className="badge badge-processing">{colorName}</span>
                      </td>
                      <td>
                        <span 
                          className={`badge ${l.isActive !== false ? 'badge-success' : 'badge-warning'} cursor-pointer hover:opacity-80`}
                          title="Click to toggle status"
                          onClick={() => handleToggleActive(l)}
                        >
                          {l.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                        </span>
                      </td>
                      <td>
                        <div className="action-btns">
                          <button className="action-btn" title="Edit" onClick={() => openEdit(l)}><Pencil /></button>
                          <button className="action-btn danger" title="Delete" onClick={() => l.id && handleDelete(l.id)}><Trash2 /></button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>
      </div>

      {/* Add / Edit Modal */}
      <Modal
        isOpen={modalOpen}
        onClose={() => { setModalOpen(false); resetForm(); }}
        title={editing ? 'Edit Lab Entry' : 'Add New Lab Entry'}
        subtitle="Foundry Azure Industrial Protocol"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit}>
              💾 {editing ? 'Update Lab Entry' : 'Register Lab Entry'}
            </button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">MLR Name</label>
          <input className="form-input" placeholder="e.g. Lab Formula BB-01" value={form.mlrName} onChange={(e) => setForm({ ...form, mlrName: e.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label">MLR Code</label>
          <input className="form-input" placeholder="LAB-2024-004" value={form.mlrCode} onChange={(e) => setForm({ ...form, mlrCode: e.target.value })} />
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Color</label>
            <select className="form-select" value={form.colorMasterId} onChange={(e) => setForm({ ...form, colorMasterId: e.target.value })}>
              <option value="">Select Color</option>
              {colors.map((c) => (
                <option key={c.colorMasterId} value={c.colorMasterId}>{c.colorName}</option>
              ))}
            </select>
          </div>
        </div>
      </Modal>
    </>
  );
}
