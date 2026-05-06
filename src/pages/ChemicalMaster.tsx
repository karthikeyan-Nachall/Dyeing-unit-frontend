import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { chemicalService, brandService } from '../services/api';
import type { ChemicalMaster as ChemicalType, BrandMaster as BrandType } from '../types/types';
import { formatCurrency } from '../utils/utils';
import { Pencil, Trash2, FlaskConical, Plus, Info, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const chemicalColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function ChemicalMaster() {
  const { addToast } = useToast();
  const [chemicals, setChemicals] = useState<ChemicalType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<ChemicalType | null>(null);
  const [brands, setBrands] = useState<BrandType[]>([]);
  const [form, setForm] = useState({ chemicalName: '', chemicalCode: '', baseRate: '', unit: 'kg', brandId: '' });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ chemicalName: '', chemicalCode: '', baseRate: '', unit: 'kg', brandId: '' }); setEditing(null); setIsCreating(false); };

  const fetchChemicals = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { chemicalName: { ilike: `%${searchQuery}%` } },
          { chemicalCode: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count, brandsData] = await Promise.all([
        chemicalService.getAll({
          where: whereClause,
          order: ['chemicalName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
          include: [{ relation: 'brand' }]
        }),
        chemicalService.count(whereClause),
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
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchChemicals(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchChemicals]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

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
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Master' }, { label: 'Chemical Master', active: true }]}
        searchPlaceholder="Filter chemicals..."
        onSearch={setSearchQuery}
        toolbarBeforeSearch={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <FlaskConical size={14} /> {totalCount} Items
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Chemical
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className={editing || isCreating ? "page-grid" : ""} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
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
                  <tr><td colSpan={6}><LoadingSpinner /></td></tr>
                ) : chemicals.length === 0 ? (
                  <tr><td colSpan={6} className="empty-state"><p>{searchQuery ? 'No chemicals match your search.' : 'No chemicals found. Add your first chemical.'}</p></td></tr>
                ) : chemicals.map((c, i) => (
                  <tr key={c.chemicalId} className={editing?.chemicalId === c.chemicalId ? "active-row" : ""}>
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
                        className={`badge ${c.isActive !== false ? 'badge-success' : 'badge-danger'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? "Click to toggle status" : ""}
                        onClick={() => canUpdate && handleToggleActive(c)}
                      >
                        {c.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(c)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => c.chemicalId && handleDelete(c.chemicalId)}><Trash2 size={14} /></button>}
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
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '24px' }}>
                <div>
                  <h3 style={{ fontSize: '20px', fontWeight: 800 }}>
                    {editing ? 'Edit Chemical' : 'Create Chemical'}
                  </h3>
                  <span className="text-muted" style={{ fontSize: '12px' }}>
                    Configure material properties
                  </span>
                </div>
                <button className="action-btn" onClick={resetForm}><X size={20} /></button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Chemical Name <span style={{ color: 'red' }}>*</span></label>
                  <input className="form-input" placeholder="e.g. Sodium Hydrosulphite" value={form.chemicalName} onChange={(e) => setForm({ ...form, chemicalName: e.target.value })} />
                </div>
                <div className="form-group">
                  <label className="form-label">Brand / Manufacturer</label>
                  <select className="form-select" value={form.brandId} onChange={(e) => setForm({ ...form, brandId: e.target.value })}>
                    <option value="">Select Brand</option>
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
                    <label className="form-label">Base Rate (₹) <span style={{ color: 'red' }}>*</span></label>
                    <input className="form-input" type="number" placeholder="0.00" value={form.baseRate} onChange={(e) => setForm({ ...form, baseRate: e.target.value })} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Chemical
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
