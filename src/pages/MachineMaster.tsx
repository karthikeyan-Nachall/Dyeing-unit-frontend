import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { fabricService, machineService, userService } from '../services/api';
import type { FabricMaster, MachineMaster } from '../types/types';
import { Pencil, Trash2, Factory, ChevronLeft, ChevronRight, X } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { Select } from '../components/ui/select';

const PAGE_SIZE = 8;

export default function MachineMasterPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const [machines, setMachines] = useState<MachineMaster[]>([]);
  const [fabrics, setFabrics] = useState<FabricMaster[]>([]);
  const [users, setUsers] = useState<Array<{ id: number; username: string }>>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(0);
  const [loading, setLoading] = useState(true);
  const [isCreating, setIsCreating] = useState(false);
  const [editing, setEditing] = useState<MachineMaster | null>(null);
  const { hasPermission } = useAuth();

  const canCreate = hasPermission('Masters', 'create');
  const canUpdate = hasPermission('Masters', 'update');
  const canDelete = hasPermission('Masters', 'delete');

  const [searchQuery, setSearchQuery] = useState('');

  const [form, setForm] = useState({
    machineName: '',
    minCapacity: '',
    maxCapacity: '',
    fabricType: '',
    handledBy: 0,
  });

  const resetForm = () => {
    setForm({
      machineName: '',
      minCapacity: '',
      maxCapacity: '',
      fabricType: '',
      handledBy: 0,
    });
    setEditing(null);
    setIsCreating(false);
  };

  const fetchMachines = useCallback(async () => {
    setLoading(true);
    try {
      const whereClause = searchQuery
        ? {
            or: [
              { machineName: { ilike: `%${searchQuery}%` } },
              { machineCode: { ilike: `%${searchQuery}%` } },
              { fabricType: { ilike: `%${searchQuery}%` } },
            ],
          }
        : {};

      const [data, count] = await Promise.all([
        machineService.getAll({
          where: whereClause,
          order: ['machineCode ASC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
          include: [{ relation: 'handler' }],
        }),
        machineService.count(whereClause),
      ]);
      setMachines(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to fetch machines');
    } finally {
      setLoading(false);
    }
  }, [addToast, searchQuery, page]);

  useEffect(() => {
    fabricService.getAll().then(setFabrics).catch(() => {});
    userService
      .getAssignable()
      .then((res) => {
        const rawList = Array.isArray((res as { data?: unknown })?.data)
          ? (res as { data: Array<{ id?: string | number; username?: string }> }).data
          : Array.isArray(res)
            ? (res as Array<{ id?: string | number; username?: string }>)
            : [];
        setUsers(
          rawList
            .map((u) => ({ id: Number(u.id), username: u.username || '' }))
            .filter((u) => !Number.isNaN(u.id)),
        );
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      void fetchMachines();
    }, 300);
    return () => clearTimeout(timer);
  }, [fetchMachines]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery]);

  const handleSubmit = async () => {
    if (!form.machineName.trim()) {
      addToast('error', 'Machine name is required');
      return;
    }
    try {
      const payload = {
        machineName: form.machineName.trim(),
        minCapacity: form.minCapacity ? Number(form.minCapacity) : undefined,
        maxCapacity: form.maxCapacity ? Number(form.maxCapacity) : undefined,
        fabricType: form.fabricType.trim() || undefined,
        handledBy: form.handledBy > 0 ? form.handledBy : undefined,
        isActive: true,
      };
      if (editing?.machineMasterId) {
        await machineService.patch(editing.machineMasterId, payload);
        addToast('success', 'Machine updated successfully');
      } else {
        await machineService.create(payload);
        addToast('success', 'Machine registered successfully');
      }
      resetForm();
      void fetchMachines();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save machine');
    }
  };

  const openEdit = (item: MachineMaster) => {
    setEditing(item);
    setIsCreating(false);
    setForm({
      machineName: item.machineName ?? '',
      minCapacity: item.minCapacity != null ? String(item.minCapacity) : '',
      maxCapacity: item.maxCapacity != null ? String(item.maxCapacity) : '',
      fabricType: item.fabricType ?? '',
      handledBy: item.handledBy ?? 0,
    });
  };

  const handleToggleActive = async (item: MachineMaster) => {
    if (!item.machineMasterId || !canUpdate) return;
    try {
      await machineService.patch(item.machineMasterId, { isActive: !item.isActive });
      addToast('success', 'Status updated successfully');
      void fetchMachines();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to update status');
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this machine?')) return;
    try {
      await machineService.delete(id);
      addToast('success', 'Machine deleted');
      void fetchMachines();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to delete');
    }
  };

  const fabricOptions = fabrics.map((f) => ({
    value: f.fabricName,
    label: f.fabricName,
  }));

  const totalPages = Math.ceil(totalCount / PAGE_SIZE);

  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Machine Master', active: true },
        ]}
        searchPlaceholder="Filter machines..."
        onSearch={setSearchQuery}
        actions={
          <>
            <span className="badge badge-processing" style={{ padding: '8px 16px', fontSize: '13px' }}>
              <Factory size={14} /> {totalCount} Machines
            </span>
            {!editing && !isCreating && canCreate && (
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  resetForm();
                  setIsCreating(true);
                }}
              >
                <Factory size={18} /> Add New Machine
              </button>
            )}
          </>
        }
      />

      <div className="page-content">
        <div
          className={editing || isCreating ? 'page-grid' : ''}
          style={editing || isCreating ? { gridTemplateColumns: '1fr 400px' } : {}}
        >
          <div className="table-container">
            <div className="table-header">
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, marginBottom: '4px' }}>
                  Machine registry
                </h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  {searchQuery
                    ? `Showing ${machines.length} results`
                    : `Total ${totalCount} machines registered`}
                </span>
              </div>
            </div>

            {loading ? (
              <LoadingSpinner />
            ) : (
              <>
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Machine ID</th>
                      <th>Name</th>
                      <th>Min Capacity</th>
                      <th>Max Capacity</th>
                      <th>Fabric Type</th>
                      <th>Handled By</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {machines.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="empty-state">
                          <p>
                            {searchQuery
                              ? 'No machines match your search.'
                              : 'No machines found. Create your first machine.'}
                          </p>
                        </td>
                      </tr>
                    ) : (
                      machines.map((m) => (
                        <tr
                          key={m.machineMasterId}
                          className={
                            editing?.machineMasterId === m.machineMasterId ? 'active-row' : ''
                          }
                        >
                          <td>
                            <div style={{ fontWeight: 700, color: 'var(--color-primary)' }}>
                              {m.machineCode}
                            </div>
                          </td>
                          <td>
                            <div style={{ fontWeight: 600 }}>{m.machineName}</div>
                          </td>
                          <td>{m.minCapacity ?? '—'}</td>
                          <td>{m.maxCapacity ?? '—'}</td>
                          <td>{m.fabricType || '—'}</td>
                          <td>{m.handler?.username ?? '—'}</td>
                          <td>
                            <span
                              className={`badge ${m.isActive !== false ? 'badge-verified' : 'badge-pending'} ${canUpdate ? 'cursor-pointer hover:opacity-80' : ''}`}
                              title={canUpdate ? 'Click to toggle status' : ''}
                              onClick={() => canUpdate && handleToggleActive(m)}
                            >
                              {m.isActive !== false ? 'ACTIVE' : 'INACTIVE'}
                            </span>
                          </td>
                          <td>
                            {(canUpdate || canDelete) && (
                              <div className="action-btns">
                                {canUpdate && (
                                  <button
                                    className="action-btn"
                                    title="Edit"
                                    onClick={() => openEdit(m)}
                                  >
                                    <Pencil size={16} />
                                  </button>
                                )}
                                {canDelete && m.machineMasterId != null && (
                                  <button
                                    className="action-btn danger"
                                    title="Delete"
                                    onClick={() => void handleDelete(m.machineMasterId!)}
                                  >
                                    <Trash2 size={16} />
                                  </button>
                                )}
                              </div>
                            )}
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>

                {totalPages > 1 && (
                  <div className="table-pagination">
                    <span className="table-pagination-info">
                      Page {page + 1} of {totalPages}
                    </span>
                    <div className="table-pagination-btns">
                      <button disabled={page === 0} onClick={() => setPage(page - 1)}>
                        <ChevronLeft size={14} />
                      </button>
                      <button
                        disabled={page >= totalPages - 1}
                        onClick={() => setPage(page + 1)}
                      >
                        <ChevronRight size={14} />
                      </button>
                    </div>
                  </div>
                )}
              </>
            )}
          </div>

          {(editing || isCreating) && (
            <div
              className="card"
              style={{
                position: 'sticky',
                top: '24px',
                maxHeight: 'calc(100vh - 48px)',
                overflowY: 'auto',
                padding: '24px',
              }}
            >
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title">
                    {editing ? 'Edit Machine' : 'Create Machine'}
                  </h3>
                  <span className="form-panel-header__subtitle">
                    {editing ? `ID: ${editing.machineCode}` : 'Auto ID: MA10001…'}
                  </span>
                </div>
                <button
                  type="button"
                  className="form-panel-header__close action-btn"
                  onClick={resetForm}
                  aria-label="Close panel"
                >
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                <div className="form-group">
                  <label className="form-label">
                    Machine Name <span style={{ color: 'red' }}>*</span>
                  </label>
                  <input
                    className="form-input"
                    placeholder="Enter machine name"
                    value={form.machineName}
                    onChange={(e) => setForm({ ...form, machineName: e.target.value })}
                  />
                </div>
                <div
                  className="form-row"
                  style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}
                >
                  <div className="form-group">
                    <label className="form-label">Min Capacity</label>
                    <input
                      className="form-input"
                      type="number"
                      placeholder="0"
                      value={form.minCapacity}
                      onChange={(e) => setForm({ ...form, minCapacity: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Max Capacity</label>
                    <input
                      className="form-input"
                      type="number"
                      placeholder="0"
                      value={form.maxCapacity}
                      onChange={(e) => setForm({ ...form, maxCapacity: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Fabric Type</label>
                  <Select
                    value={form.fabricType}
                    onValueChange={(v) => setForm({ ...form, fabricType: v })}
                    options={[{ value: '', label: '— Select fabric —' }, ...fabricOptions]}
                    className="h-[38px]"
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Handled By</label>
                  <Select
                    value={form.handledBy ? String(form.handledBy) : ''}
                    onValueChange={(v) => setForm({ ...form, handledBy: Number(v) || 0 })}
                    options={[
                      { value: '', label: '— Unassigned —' },
                      ...users.map((u) => ({ value: String(u.id), label: u.username })),
                    ]}
                    className="h-[38px]"
                  />
                </div>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  marginTop: '32px',
                  paddingTop: '24px',
                  borderTop: '1px solid #e2e8f0',
                }}
              >
                <button className="btn btn-secondary btn-full" onClick={resetForm}>
                  Cancel
                </button>
                <button className="btn btn-primary btn-full" onClick={() => void handleSubmit()}>
                  {editing ? 'Update' : 'Save'} Machine
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </>
  );
}
