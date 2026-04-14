import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { dyeService, brandService } from '../services/api';
import type { DyeMaster as DyeType, BrandMaster as BrandType } from '../types/types';
import { formatCurrency } from '../utils/utils';
import { Pencil, Trash2, Droplets, Plus, Info } from 'lucide-react';

const dyeColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function DyeMaster() {
  const { addToast } = useToast();
  const [dyes, setDyes] = useState<DyeType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<DyeType | null>(null);
  const [brands, setBrands] = useState<BrandType[]>([]);
  const [form, setForm] = useState({ dyeName: '', dyeCode: '', baseRate: '', unit: 'kg', brandId: '' });

  const resetForm = () => { setForm({ dyeName: '', dyeCode: '', baseRate: '', unit: 'kg', brandId: '' }); setEditing(null); };

  const fetchDyes = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count, brandsData] = await Promise.all([
        dyeService.getAll({
          order: ['dyeName ASC'],
          include: [{ relation: 'brand' }]
        }),
        dyeService.count(),
        brandService.getAll({ order: ['brandName ASC'] }),
      ]);
      setDyes(data);
      setTotalCount(count);
      setBrands(brandsData.filter(b => b.isActive !== false));
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch dyes');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchDyes(); }, [fetchDyes]);

  const handleSubmit = async () => {
    if (!form.dyeName.trim() || !form.baseRate) {
      addToast('error', 'Dye name and base rate are required');
      return;
    }
    try {
      const payload = {
        dyeName: form.dyeName,
        dyeCode: form.dyeCode,
        baseRate: Number(form.baseRate),
        brandId: form.brandId ? Number(form.brandId) : undefined,
        isActive: true,
      };
      if (editing && editing.dyeId) {
        await dyeService.patch(editing.dyeId, payload);
        addToast('success', 'Dye updated successfully');
      } else {
        await dyeService.create(payload);
        addToast('success', 'Dye created successfully');
      }
      setModalOpen(false);
      resetForm();
      fetchDyes();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save dye');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.dyeId) return;
    try {
      await dyeService.patch(item.dyeId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchDyes();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this dye?')) return;
    try {
      await dyeService.delete(id);
      addToast('success', 'Dye deleted');
      fetchDyes();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (d: DyeType) => {
    setEditing(d);
    setForm({
      dyeName: d.dyeName || '',
      dyeCode: d.dyeCode || '',
      baseRate: String(d.baseRate || ''),
      unit: 'kg',
      brandId: d.brandId ? String(d.brandId) : '',
    });
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredDyes = dyes.filter((d) =>
    d.dyeName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    d.dyeCode?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Dye Master', active: true }]}
        searchPlaceholder="Filter dyes..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className="page-title">Dye Master</h1>
            <p className="page-subtitle">Manage chemical pigment inventory and base pricing.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Droplets size={14} /> {totalCount} Items
            </span>
            <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus size={16} /> New Dye
            </button>
          </div>
        </div>

        {/* Dye Table */}
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Dye Name</th>
                <th>Brand</th>
                <th>Unit</th>
                <th>Base Rate (₹)</th>
                <th>Status</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr><td colSpan={5}><LoadingSpinner /></td></tr>
              ) : filteredDyes.length === 0 ? (
                <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No dyes match your search.' : 'No dyes found. Add your first dye.'}</p></td></tr>
              ) : filteredDyes.map((d, i) => (
                <tr key={d.dyeId}>
                  <td style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: dyeColors[i % dyeColors.length], flexShrink: 0 }} />
                    <span style={{ fontWeight: 600 }}>{d.dyeName}</span>
                  </td>
                  <td>
                    <span className="badge badge-info" style={{ opacity: d.brand ? 1 : 0.5 }}>
                      {d.brand?.brandName || 'No Brand'}
                    </span>
                  </td>
                  <td>kg</td>
                  <td>{formatCurrency(d.baseRate)}</td>
                  <td>
                    <span 
                      className={`badge ${d.isActive !== false ? 'badge-success' : 'badge-danger'} cursor-pointer hover:opacity-80`}
                      title="Click to toggle status"
                      onClick={() => handleToggleActive(d)}
                    >
                      {d.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="action-btns">
                      <button className="action-btn" title="Edit" onClick={() => openEdit(d)}><Pencil /></button>
                      <button className="action-btn danger" title="Delete" onClick={() => d.dyeId && handleDelete(d.dyeId)}><Trash2 /></button>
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
        title={editing ? 'Edit Dye' : 'Add New Dye'}
        subtitle="Configure material properties for the master catalog"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Discard</button>
            <button className="btn btn-primary" onClick={handleSubmit}>Confirm {editing ? 'Update' : 'Add'}</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Dye Name</label>
          <input className="form-input" placeholder="e.g. Cobalt Foundry Azure" value={form.dyeName} onChange={(e) => setForm({ ...form, dyeName: e.target.value })} />
        </div>
        <div className="form-group">
          <label className="form-label">Brand / Manufacturer</label>
          <select className="form-select" value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })}>
            <option value="">Select Brand (Optional)</option>
            {brands.map(b => (
              <option key={b.brandId} value={b.brandId}>{b.brandName}</option>
            ))}
          </select>
        </div>
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Unit</label>
            <select className="form-select" value={form.unit} onChange={(e) => setForm({ ...form, unit: e.target.value })}>
              <option value="kg">kg</option>
              <option value="ltr">ltr</option>
            </select>
          </div>
          <div className="form-group">
            <label className="form-label">Base Rate (₹)</label>
            <input className="form-input" type="number" placeholder="0.00" value={form.baseRate} onChange={(e) => setForm({ ...form, baseRate: e.target.value })} />
          </div>
        </div>
        <div className="info-card">
          <Info size={16} />
          <span>Adding a new dye will automatically update the cost estimation for any pending lab batches that utilize this pigment profile.</span>
        </div>
      </Modal>
    </>
  );
}
