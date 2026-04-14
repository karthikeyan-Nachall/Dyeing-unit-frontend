import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import Modal from '../components/Modal';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { chemicalService, brandService } from '../services/api';
import type { ChemicalMaster as ChemicalType, BrandMaster as BrandType } from '../types/types';
import { formatCurrency } from '../utils/utils';
import { Pencil, Trash2, FlaskConical, Plus, Info } from 'lucide-react';

const chemicalColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function ChemicalMaster() {
  const { addToast } = useToast();
  const [chemicals, setChemicals] = useState<ChemicalType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<ChemicalType | null>(null);
  const [brands, setBrands] = useState<BrandType[]>([]);
  const [form, setForm] = useState({ chemicalName: '', chemicalCode: '', baseRate: '', unit: 'kg', brandId: '' });

  const resetForm = () => { setForm({ chemicalName: '', chemicalCode: '', baseRate: '', unit: 'kg', brandId: '' }); setEditing(null); };

  const fetchChemicals = useCallback(async () => {
    setLoading(true);
    try {
      const [data, count, brandsData] = await Promise.all([
        chemicalService.getAll({
          order: ['chemicalName ASC'],
          include: [{ relation: 'brand' }]
        }),
        chemicalService.count(),
        brandService.getAll({ order: ['brandName ASC'] }),
      ]);
      setChemicals(data);
      setTotalCount(count);
      setBrands(brandsData.filter(b => b.isActive !== false));
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch chemicals');
    } finally {
      setLoading(false);
    }
  }, [addToast]);

  useEffect(() => { fetchChemicals(); }, [fetchChemicals]);

  const handleSubmit = async () => {
    if (!form.chemicalName.trim() || !form.baseRate) {
      addToast('error', 'Chemical name and base rate are required');
      return;
    }
    try {
      const payload = {
        chemicalName: form.chemicalName,
        chemicalCode: form.chemicalCode,
        baseRate: Number(form.baseRate),
        brandId: form.brandId ? Number(form.brandId) : undefined,
        isActive: true,
      };
      if (editing && editing.chemicalId) {
        await chemicalService.patch(editing.chemicalId, payload);
        addToast('success', 'Chemical updated successfully');
      } else {
        await chemicalService.create(payload);
        addToast('success', 'Chemical created successfully');
      }
      setModalOpen(false);
      resetForm();
      fetchChemicals();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save chemical');
    }
  };

  const handleToggleActive = async (item: any) => {
    if (!item.chemicalId) return;
    try {
      await chemicalService.patch(item.chemicalId, { isActive: !item.isActive });
      addToast('success', `Status updated successfully`);
      fetchChemicals();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this chemical?')) return;
    try {
      await chemicalService.delete(id);
      addToast('success', 'Chemical deleted');
      fetchChemicals();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const openEdit = (c: ChemicalType) => {
    setEditing(c);
    setForm({
      chemicalName: c.chemicalName || '',
      chemicalCode: c.chemicalCode || '',
      baseRate: String(c.baseRate || ''),
      unit: 'kg',
      brandId: c.brandId ? String(c.brandId) : '',
    });
    setModalOpen(true);
  };

  const [searchQuery, setSearchQuery] = useState('');

  const filteredChemicals = chemicals.filter((c) =>
    c.chemicalName?.toLowerCase().includes(searchQuery.toLowerCase()) ||
    c.chemicalCode?.toLowerCase().includes(searchQuery.toLowerCase())
  );

  return (
    <>
      <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Master' }, { label: 'Chemical Master', active: true }]}
        searchPlaceholder="Filter chemicals..."
        onSearch={setSearchQuery}
      />
      <div className="page-content">
        <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
          <div>
            <h1 className="page-title">Chemical Master</h1>
            <p className="page-subtitle">Manage processing chemical inventory and base pricing.</p>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <FlaskConical size={14} /> {totalCount} Items
            </span>
            <button className="btn btn-primary" onClick={() => { resetForm(); setModalOpen(true); }}>
              <Plus size={16} /> New Chemical
            </button>
          </div>
        </div>

        {/* Chemical Table */}
        <div className="table-container">
          <table className="data-table">
            <thead>
              <tr>
                <th>Chemical Name</th>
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
              ) : filteredChemicals.length === 0 ? (
                <tr><td colSpan={5} className="empty-state"><p>{searchQuery ? 'No chemicals match your search.' : 'No chemicals found. Add your first chemical.'}</p></td></tr>
              ) : filteredChemicals.map((c, i) => (
                <tr key={c.chemicalId}>
                  <td style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: chemicalColors[i % chemicalColors.length], flexShrink: 0 }} />
                    <span style={{ fontWeight: 600 }}>{c.chemicalName}</span>
                  </td>
                  <td>
                    <span className="badge badge-info" style={{ opacity: c.brand ? 1 : 0.5 }}>
                      {c.brand?.brandName || 'No Brand'}
                    </span>
                  </td>
                  <td>kg</td>
                  <td>{formatCurrency(c.baseRate)}</td>
                  <td>
                    <span 
                      className={`badge ${c.isActive !== false ? 'badge-success' : 'badge-danger'} cursor-pointer hover:opacity-80`}
                      title="Click to toggle status"
                      onClick={() => handleToggleActive(c)}
                    >
                      {c.isActive !== false ? 'Active' : 'Inactive'}
                    </span>
                  </td>
                  <td>
                    <div className="action-btns">
                      <button className="action-btn" title="Edit" onClick={() => openEdit(c)}><Pencil /></button>
                      <button className="action-btn danger" title="Delete" onClick={() => c.chemicalId && handleDelete(c.chemicalId)}><Trash2 /></button>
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
        title={editing ? 'Edit Chemical' : 'Add New Chemical'}
        subtitle="Configure material properties for the master catalog"
        footer={
          <>
            <button className="btn btn-secondary" onClick={() => { setModalOpen(false); resetForm(); }}>Discard</button>
            <button className="btn btn-primary" onClick={handleSubmit}>Confirm {editing ? 'Update' : 'Add'}</button>
          </>
        }
      >
        <div className="form-group">
          <label className="form-label">Chemical Name</label>
          <input className="form-input" placeholder="e.g. Sodium Hydrosulphite" value={form.chemicalName} onChange={(e) => setForm({ ...form, chemicalName: e.target.value })} />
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
          <span>Adding a new chemical will automatically update the cost estimation for any pending lab batches that utilize this profile.</span>
        </div>
      </Modal>
    </>
  );
}
