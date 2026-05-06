import { useEffect, useState, useCallback } from 'react';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { dyeService, brandService } from '../services/api';
import type { DyeMaster as DyeType, BrandMaster as BrandType } from '../types/types';
import { formatCurrency } from '../utils/utils';
import { Pencil, Trash2, Droplets, Plus, Info, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const dyeColors = ['#1565c0', '#2e7d32', '#e65100', '#7b1fa2', '#c62828', '#00838f', '#4e342e'];

export default function DyeMaster() {
  const { addToast } = useToast();
  const [dyes, setDyes] = useState<DyeType[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<DyeType | null>(null);
  const [brands, setBrands] = useState<BrandType[]>([]);
  const [form, setForm] = useState({ dyeName: '', dyeCode: '', baseRate: '', unit: 'kg', brandId: '' });
  const { hasPermission } = useAuth();
  
  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(0);
  const PAGE_SIZE = 8;

  const resetForm = () => { setForm({ dyeName: '', dyeCode: '', baseRate: '', unit: 'kg', brandId: '' }); setEditing(null); setIsCreating(false); };

  const fetchDyes = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery ? {
        or: [
          { dyeName: { ilike: `%${searchQuery}%` } },
          { dyeCode: { ilike: `%${searchQuery}%` } }
        ]
      } : {};

      const [data, count, brandsData] = await Promise.all([
        dyeService.getAll({
          where: whereClause,
          order: ['dyeName ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
          include: [{ relation: 'brand' }]
        }),
        dyeService.count(whereClause),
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
  }, [addToast, searchQuery, page]);

  useEffect(() => { 
    const timer = setTimeout(() => {
      fetchDyes(); 
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchDyes]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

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
    setIsCreating(false);
  };



  return (
    <>
      <Header
        breadcrumbs={[{ label: 'Master' }, { label: 'Dye Master', active: true }]}
        searchPlaceholder="Filter dyes..."
        onSearch={setSearchQuery}
        toolbarBeforeSearch={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Droplets size={14} /> {totalCount} Items
            </span>
            {!editing && !isCreating && canCreate && (
              <button type="button" className="btn btn-primary" onClick={() => { resetForm(); setIsCreating(true); }}>
                <Plus size={16} /> New Dye
              </button>
            )}
          </>
        }
      />
      <div className="page-content">
        <div className={editing || isCreating ? "page-grid" : ""} style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}>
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
                  <tr><td colSpan={6}><LoadingSpinner /></td></tr>
                ) : dyes.length === 0 ? (
                  <tr><td colSpan={6} className="empty-state"><p>{searchQuery ? 'No dyes match your search.' : 'No dyes found. Add your first dye.'}</p></td></tr>
                ) : dyes.map((d, i) => (
                  <tr key={d.dyeId} className={editing?.dyeId === d.dyeId ? "active-row" : ""}>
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
                        className={`badge ${d.isActive !== false ? 'badge-success' : 'badge-danger'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                        title={canUpdate ? "Click to toggle status" : ""}
                        onClick={() => canUpdate && handleToggleActive(d)}
                      >
                        {d.isActive !== false ? 'Active' : 'Inactive'}
                      </span>
                    </td>
                    <td>
                      {(canUpdate || canDelete) && (
                        <div className="action-btns">
                          {canUpdate && <button className="action-btn" title="Edit" onClick={() => openEdit(d)}><Pencil size={14} /></button>}
                          {canDelete && <button className="action-btn danger" title="Delete" onClick={() => d.dyeId && handleDelete(d.dyeId)}><Trash2 size={14} /></button>}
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
                    {editing ? 'Edit Dye' : 'Create Dye'}
                  </h3>
                  <span className="text-muted" style={{ fontSize: '12px' }}>
                    Configure material properties
                  </span>
                </div>
                <button className="action-btn" onClick={resetForm}><X size={20} /></button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Dye Name <span style={{ color: 'red' }}>*</span></label>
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
                    <label className="form-label">Base Rate (₹) <span style={{ color: 'red' }}>*</span></label>
                    <input className="form-input" type="number" placeholder="0.00" value={form.baseRate} onChange={(e) => setForm({ ...form, baseRate: e.target.value })} />
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '12px', marginTop: '32px', paddingTop: '24px', borderTop: '1px solid #e2e8f0' }}>
                <button className="btn btn-secondary btn-full" onClick={resetForm}>Cancel</button>
                <button className="btn btn-primary btn-full" onClick={handleSubmit}>
                  {editing ? 'Update' : 'Save'} Dye
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
