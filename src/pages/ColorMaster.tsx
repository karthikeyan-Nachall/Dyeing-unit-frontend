import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { colorService } from '../services/api';
import type { ColorMaster as ColorType } from '../types/types';
import { Pencil, Trash2, Palette, Plus, Info } from 'lucide-react';

const categoryColors: Record<string, string> = {
  Light: '#42a5f5',
  Medium: '#66bb6a',
  Dark: '#5c6bc0',
  Bright: '#ef5350',
  Neutral: '#9e9e9e',
};

export default function ColorMaster() {
  const { addToast } = useToast();
  const [colors, setColors] = useState<ColorType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ColorType | null>(null);
  const [form, setForm] = useState({ colorName: '', colorCode: '', colorCategory: '' });

  const resetForm = () => { setForm({ colorName: '', colorCode: '', colorCategory: '' }); setEditing(null); };

  const fetchColors = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count] = await Promise.all([
        colorService.getAll({ order: ['colorName ASC'] }),
        colorService.count(),
      ]);
      setColors(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch colors');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchColors(); }, [fetchColors]);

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
      setModalOpen(false);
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
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredColors = colors.filter((c) =>
    c.colorName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.colorCode?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.colorCategory?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Color Master', active: true }]}
        searchPlaceholder="Filter colors..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className="page-title">Color Master</h1>
            <p className="page-subtitle">Managing industrial dye spectrum and pigment specifications.</p>
          </div>
          <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
            <Plus size={16} /> Register New Color
          </button>
        </div>

        <div className="stats-row" style={{ gridTemplateColumns: 'repeat(3, 1fr)' }}>
          <StatCard label="Active Colors" value={totalCount} icon={<Palette />} />
          <StatCard label="Categories" value={new Set(colors.map(c => c.colorCategory).filter(Boolean)).size || 0} icon={<span style={{ fontSize: '18px' }}>🎨</span>} />
          <StatCard label="With Lab Formulas" value={colors.filter(c => c.labMasters && c.labMasters.length > 0).length || '—'} icon={<span style={{ fontSize: '18px' }}>🧪</span>} />
        </div>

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
              ) : filteredColors.length === 0 ? (
                <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No colors match your search.' : 'No colors found. Register your first color.'}</p></td></tr>
              ) : filteredColors.map((c) => (
                <tr key={c.colorMasterId}>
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
                      className={`badge ${c.isActive !== false ? 'badge-success' : 'badge-warning'} cursor-pointer hover:opacity-80`}
                      title="Click to toggle status"
                      onClick={() => handleToggleActive(c)}
                    >
                      {c.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                    </span>
                  </td>
                  <td>
                    <div className="action-btns">
                      <button className="action-btn" title="Edit" onClick={() => openEdit(c)}><Pencil /></button>
                      <button className="action-btn danger" title="Delete" onClick={() => c.colorMasterId && handleDelete(c.colorMasterId)}><Trash2 /></button>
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
        title={editing ? 'Edit Color' : 'Add New Color'}
        icon={<Palette size={24} color="var(--color-primary)" />}
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Cancel</button>
            <button className="btn btn-primary" onClick={handleSubmit}>Confirm Registration</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Color Name</label>
          <input className="form-input" placeholder="e.g. Cobalt Prime #405" value={form.colorName} onChange={(e) => setForm({ ...form, colorName: e.target.value })} />
          <span style={{ fontSize: '11px', color: 'var(--color-text-muted)', marginTop: '4px', display: 'block' }}>
            Use the standard industrial naming convention: [Pigment] [Grade] [Batch]
          </span>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Color Code</label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <div style={{ width: '36px', height: '36px', borderRadius: '6px', background: '#003D9B', flexShrink: 0 }} />
              <input className="form-input" placeholder="#003D9B" value={form.colorCode} onChange={(e) => setForm({ ...form, colorCode: e.target.value })} />
            </div>
          </div>
          <div className="form-group">
            <label className="form-label">Category</label>
            <select className="form-select" value={form.colorCategory} onChange={(e) => setForm({ ...form, colorCategory: e.target.value })}>
              <option value="">Select category</option>
              <option value="Light">Light</option>
              <option value="Medium">Medium</option>
              <option value="Dark">Dark</option>
              <option value="Bright">Bright</option>
              <option value="Neutral">Neutral</option>
            </select>
          </div>
        </div>
        <div className="info-card" style={{ marginTop: '8px' }}>
          <Info size={16} />
          <span>New registrations will undergo automatic spectrophotometer verification upon first batch.</span>
        </div>
      </Modal>
    </>
  );
}
