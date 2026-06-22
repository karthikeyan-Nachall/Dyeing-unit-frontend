import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Trash2, Navigation } from 'lucide-react';
import { batchService, machineService } from '../services/api';
import LoadingSpinner from './LoadingSpinner';
import { useToast } from './Toast';
import { Select } from './ui/select';
import type { Batch, MachineMaster } from '../types/types';

interface Props {
  onClose: () => void;
  enquiryId?: number;
  enquiryItemId: number;
  jobId: string;
  orderNo?: string | null;
  enquiryRef?: string;
  inwardDcNumber?: string | null;
  fabricName?: string | null;
  lotTotalKg?: number;
  lotRemainingKg?: number;
  onBatchesChanged?: () => void;
  onLotSplitComplete?: () => void;
}

function capacityLabel(m: MachineMaster): string {
  const min = m.minCapacity != null ? Number(m.minCapacity) : null;
  const max = m.maxCapacity != null ? Number(m.maxCapacity) : null;
  if (min != null && max != null) return `${min}–${max} kg`;
  if (min != null) return `min ${min} kg`;
  if (max != null) return `max ${max} kg`;
  return 'any capacity';
}

function fabricMatches(machineFabric: string | undefined, jobFabric: string | undefined): boolean {
  if (!machineFabric?.trim()) return true;
  if (!jobFabric?.trim()) return true;
  return machineFabric.trim().toLowerCase() === jobFabric.trim().toLowerCase();
}

function machineCanTakeFromLot(m: MachineMaster, remainingKg: number): boolean {
  const min = m.minCapacity != null ? Number(m.minCapacity) : 0;
  if (min <= 0) return remainingKg > 0.01;
  return remainingKg >= min - 0.001;
}

function allowedQtyRange(
  machine: MachineMaster | null,
  remainingKg: number,
  machineLoadKg = 0,
): {
  min: number;
  max: number;
  valid: boolean;
  machineFreeKg: number;
  issue: 'none' | 'lot_below_min' | 'machine_full' | 'machine_free_below_min';
} {
  if (!machine) {
    return {
      min: 0.01,
      max: remainingKg,
      valid: remainingKg > 0.01,
      machineFreeKg: remainingKg,
      issue: remainingKg > 0.01 ? 'none' : 'lot_below_min',
    };
  }
  const capMin = machine.minCapacity != null ? Number(machine.minCapacity) : 0;
  const capMax =
    machine.maxCapacity != null ? Number(machine.maxCapacity) : remainingKg;
  const min = Math.max(capMin, 0.01);
  const machineFreeKg = Math.max(0, capMax - machineLoadKg);
  const max = Math.min(machineFreeKg, remainingKg);
  const valid = max >= min - 0.001;

  let issue: 'none' | 'lot_below_min' | 'machine_full' | 'machine_free_below_min' = 'none';
  if (!valid) {
    if (remainingKg < min - 0.001) {
      issue = 'lot_below_min';
    } else if (machineFreeKg <= 0.001) {
      issue = 'machine_full';
    } else {
      issue = 'machine_free_below_min';
    }
  }

  return { min, max, valid, machineFreeKg, issue };
}

function qtyRangeMessage(
  qtyRange: ReturnType<typeof allowedQtyRange>,
  machine: MachineMaster,
  remainingKg: number,
  machineLoadKg: number,
): string {
  const capMax = machine.maxCapacity != null ? Number(machine.maxCapacity) : null;
  switch (qtyRange.issue) {
    case 'lot_below_min':
      return `Remaining lot (${remainingKg.toFixed(2)} kg) is below this machine's minimum (${machine.minCapacity} kg).`;
    case 'machine_full':
      return capMax != null
        ? `Machine is full (${machineLoadKg.toFixed(2)} kg loaded of ${capMax} kg max). Choose another machine or complete in-progress batches.`
        : `Machine is fully loaded (${machineLoadKg.toFixed(2)} kg). Choose another machine.`;
    case 'machine_free_below_min':
      return `Only ${qtyRange.machineFreeKg.toFixed(2)} kg free on this machine (${machineLoadKg.toFixed(2)} kg loaded${capMax != null ? ` of ${capMax} kg max` : ''}). Minimum batch is ${machine.minCapacity} kg — choose another machine.`;
    default:
      return '';
  }
}

export default function BatchManagementPanel({
  onClose,
  enquiryId,
  enquiryItemId,
  jobId,
  orderNo,
  enquiryRef,
  inwardDcNumber,
  fabricName,
  lotTotalKg = 0,
  lotRemainingKg = 0,
  onBatchesChanged,
  onLotSplitComplete,
}: Props) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [machines, setMachines] = useState<MachineMaster[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  const [newBatchQty, setNewBatchQty] = useState('');
  const [newBatchRemarks, setNewBatchRemarks] = useState('');
  const [machineMasterId, setMachineMasterId] = useState<number>(0);
  const [machineLoadKg, setMachineLoadKg] = useState(0);
  const [machineLoads, setMachineLoads] = useState<Record<number, number>>({});

  useEffect(() => {
    if (enquiryItemId) {
      void loadBatches();
    }
    machineService
      .getAll({ where: { isActive: true }, order: ['machineCode ASC'] })
      .then(setMachines)
      .catch(() => {});
  }, [enquiryItemId]);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const data = await batchService.list(enquiryItemId);
      setBatches(data);
      const allocated = (Array.isArray(data) ? data : []).reduce(
        (sum, b) => sum + Number(b.quantity || 0),
        0,
      );
      const total = lotTotalKg > 0 ? lotTotalKg : allocated;
      if (total > 0 && allocated >= total - 0.01) {
        onLotSplitComplete?.();
      }
    } catch {
      addToast('error', 'Failed to load batches');
    } finally {
      setLoading(false);
    }
  };

  const allocatedQuantity = useMemo(
    () => batches.reduce((sum, b) => sum + Number(b.quantity || 0), 0),
    [batches],
  );

  const lotTotalQuantity =
    lotTotalKg > 0 ? lotTotalKg : allocatedQuantity > 0 ? allocatedQuantity : 0;
  const remainingFromBatches = Math.max(0, lotTotalQuantity - allocatedQuantity);
  const remainingQuantity =
    lotRemainingKg > 0
      ? Math.min(lotRemainingKg, remainingFromBatches > 0 ? remainingFromBatches : lotRemainingKg)
      : remainingFromBatches;

  const machineHasFreeCapacity = (m: MachineMaster, loadKg: number): boolean => {
    const min = m.minCapacity != null ? Number(m.minCapacity) : 0;
    const max = m.maxCapacity != null ? Number(m.maxCapacity) : remainingQuantity;
    const free = Math.max(0, max - loadKg);
    if (min <= 0) return free > 0.001 || remainingQuantity > 0.001;
    return free >= min - 0.001;
  };

  const fabricLotEligibleMachines = useMemo(
    () =>
      machines.filter(
        (m) =>
          fabricMatches(m.fabricType, fabricName ?? undefined) &&
          machineCanTakeFromLot(m, remainingQuantity),
      ),
    [machines, fabricName, remainingQuantity],
  );

  const eligibleMachines = useMemo(
    () =>
      fabricLotEligibleMachines.filter((m) =>
        machineHasFreeCapacity(m, machineLoads[m.machineMasterId ?? 0] ?? 0),
      ),
    [fabricLotEligibleMachines, machineLoads, remainingQuantity],
  );

  const selectedMachine = useMemo(
    () => machines.find((m) => m.machineMasterId === machineMasterId) ?? null,
    [machines, machineMasterId],
  );

  useEffect(() => {
    if (!fabricLotEligibleMachines.length) {
      setMachineLoads({});
      return;
    }
    void Promise.all(
      fabricLotEligibleMachines.map(async (m) => {
        const id = m.machineMasterId;
        if (!id) return null;
        try {
          const r = await batchService.getMachineLoad(id, fabricName);
          return [id, Number(r.loadKg) || 0] as const;
        } catch {
          return [id, 0] as const;
        }
      }),
    ).then((entries) => {
      const next: Record<number, number> = {};
      for (const e of entries) {
        if (e) next[e[0]] = e[1];
      }
      setMachineLoads(next);
    });
  }, [fabricLotEligibleMachines, fabricName, batches]);

  useEffect(() => {
    if (machineMasterId && !eligibleMachines.some((m) => m.machineMasterId === machineMasterId)) {
      setMachineMasterId(0);
      setNewBatchQty('');
    }
  }, [machineMasterId, eligibleMachines]);

  useEffect(() => {
    if (!machineMasterId) {
      setMachineLoadKg(0);
      return;
    }
    setMachineLoadKg(machineLoads[machineMasterId] ?? 0);
  }, [machineMasterId, machineLoads]);

  const qtyRange = useMemo(
    () => allowedQtyRange(selectedMachine, remainingQuantity, machineLoadKg),
    [selectedMachine, remainingQuantity, machineLoadKg],
  );

  const machineOptions = eligibleMachines.map((m) => {
    const load = machineLoads[m.machineMasterId ?? 0] ?? 0;
    const max = m.maxCapacity != null ? Number(m.maxCapacity) : null;
    const free = max != null ? Math.max(0, max - load) : null;
    const freeLabel = free != null ? ` · ${free.toFixed(0)} kg free` : '';
    return {
      value: String(m.machineMasterId ?? 0),
      label: `${m.machineCode} — ${m.machineName} (${capacityLabel(m)}${freeLabel}${m.fabricType ? ` · ${m.fabricType}` : ''})`,
    };
  });

  const handleMachineChange = (v: string) => {
    const id = Number(v) || 0;
    setMachineMasterId(id);
    setNewBatchQty('');
  };

  const applyMaxQty = () => {
    if (!qtyRange.valid) {
      addToast('error', 'Selected machine cannot take from remaining lot at its minimum capacity');
      return;
    }
    setNewBatchQty(qtyRange.max.toFixed(2));
  };

  const handleAddBatch = async () => {
    const qty = Number(newBatchQty);
    if (!machineMasterId || !selectedMachine) {
      addToast('error', 'Please select a machine');
      return;
    }
    if (!qtyRange.valid && selectedMachine) {
      addToast('error', qtyRangeMessage(qtyRange, selectedMachine, remainingQuantity, machineLoadKg));
      return;
    }
    if (!qty || qty <= 0) {
      addToast('error', 'Please enter a valid quantity');
      return;
    }
    if (qty < qtyRange.min - 0.001) {
      addToast('error', `Batch must be at least ${qtyRange.min.toFixed(2)} kg for this machine`);
      return;
    }
    if (qty > qtyRange.max + 0.001) {
      addToast(
        'error',
        `Batch cannot exceed ${qtyRange.max.toFixed(2)} kg (machine max / remaining lot)`,
      );
      return;
    }

    setSaving(true);
    try {
      await batchService.create({
        enquiryItemId,
        quantity: qty,
        remarks: newBatchRemarks,
        machineMasterId,
      });
      addToast('success', 'Batch created with delivery challan');
      setNewBatchQty('');
      setNewBatchRemarks('');
      setMachineMasterId(0);
      await loadBatches();
      onBatchesChanged?.();
    } catch (err: unknown) {
      const msg =
        err && typeof err === 'object' && 'response' in err
          ? (err as { response?: { data?: { error?: { message?: string } } } }).response?.data?.error
              ?.message
          : null;
      addToast('error', msg || 'Failed to create batch');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBatch = async (id: number) => {
    if (!window.confirm('Delete this batch? Used lot weight will be restored.')) return;
    try {
      await batchService.delete(id);
      addToast('success', 'Batch deleted');
      await loadBatches();
      onBatchesChanged?.();
    } catch {
      addToast('error', 'Failed to delete batch');
    }
  };

  return (
    <div className="card" style={{ height: '100%', maxHeight: 'none', overflowY: 'auto', padding: '24px' }}>
      <div className="form-panel-header">
        <div>
          <h3 className="form-panel-header__title">Batch Management</h3>
          <span className="form-panel-header__subtitle">{jobId}</span>
        </div>
        <button type="button" className="form-panel-header__close action-btn" onClick={onClose} aria-label="Close panel">
          <X size={20} />
        </button>
      </div>

      <div style={{ fontSize: 11, color: '#64748b', marginBottom: 16, lineHeight: 1.5 }}>
        {orderNo ? <div><strong>Order:</strong> {orderNo}</div> : null}
        {enquiryRef ? <div><strong>Enquiry:</strong> {enquiryRef}</div> : null}
        {inwardDcNumber ? <div><strong>Inward DC:</strong> {inwardDcNumber}</div> : null}
        {fabricName ? <div><strong>Fabric:</strong> {fabricName}</div> : null}
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '12px' }}>
          <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100">
            <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#059669', fontWeight: 700 }}>Lot Total</span>
            <p style={{ fontSize: '16px', fontWeight: 700, color: '#065f46', margin: 0 }}>{lotTotalQuantity.toFixed(2)} KG</p>
          </div>
          <div className="bg-amber-50 p-3 rounded-lg border border-amber-100">
            <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#d97706', fontWeight: 700 }}>Used</span>
            <p style={{ fontSize: '16px', fontWeight: 700, color: '#92400e', margin: 0 }}>{allocatedQuantity.toFixed(2)} KG</p>
          </div>
          <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
            <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#2563eb', fontWeight: 700 }}>Remaining</span>
            <p style={{ fontSize: '16px', fontWeight: 700, color: '#1e40af', margin: 0 }}>{remainingQuantity.toFixed(2)} KG</p>
          </div>
        </div>

        {remainingQuantity > 0.01 ? (
          <div style={{ padding: '16px', border: '2px dashed #e2e8f0', borderRadius: '12px', backgroundColor: '#f8fafc' }}>
            <h4 style={{ fontSize: '13px', fontWeight: 700, margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Plus size={16} /> Create New Batch
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">Machine *</label>
                <Select
                  value={machineMasterId ? String(machineMasterId) : ''}
                  onValueChange={handleMachineChange}
                  options={
                    machineOptions.length
                      ? [{ value: '', label: '— Select machine —' }, ...machineOptions]
                      : [{ value: '', label: '— No matching machines for lot/fabric —' }]
                  }
                  className="h-[38px]"
                />
                <div style={{ fontSize: 10, color: '#64748b', marginTop: 4 }}>
                  Only machines with enough free capacity and remaining lot ≥ minimum are listed.
                </div>
              </div>

              {selectedMachine ? (
                <div
                  style={{
                    padding: 10,
                    borderRadius: 8,
                    background: qtyRange.valid ? '#eff6ff' : '#fef2f2',
                    border: `1px solid ${qtyRange.valid ? '#bfdbfe' : '#fecaca'}`,
                    fontSize: 11,
                  }}
                >
                  <div style={{ fontWeight: 700, marginBottom: 4 }}>
                    {selectedMachine.machineCode} capacity: {capacityLabel(selectedMachine)}
                  </div>
                  {qtyRange.valid ? (
                    <div style={{ color: '#1d4ed8' }}>
                      Allowed batch: <strong>{qtyRange.min.toFixed(2)}</strong> –{' '}
                      <strong>{qtyRange.max.toFixed(2)} kg</strong>
                      {machineLoadKg > 0 ? (
                        <span style={{ display: 'block', marginTop: 4, color: '#64748b' }}>
                          Machine loaded: {machineLoadKg.toFixed(2)} kg ·{' '}
                          {qtyRange.machineFreeKg.toFixed(2)} kg free on machine
                        </span>
                      ) : (
                        <span style={{ display: 'block', marginTop: 4, color: '#64748b' }}>
                          Machine free for new batches
                          {selectedMachine.maxCapacity != null
                            ? ` (up to ${Number(selectedMachine.maxCapacity)} kg per batch)`
                            : ''}
                        </span>
                      )}
                    </div>
                  ) : (
                    <div style={{ color: '#b91c1c' }}>
                      {qtyRangeMessage(qtyRange, selectedMachine, remainingQuantity, machineLoadKg)}
                    </div>
                  )}
                </div>
              ) : null}

              <div className="form-group">
                <label className="form-label">
                  Lot qty for batch (KG)
                  {qtyRange.valid ? (
                    <span style={{ fontWeight: 400, color: '#64748b', marginLeft: 6 }}>
                      ({qtyRange.min.toFixed(0)}–{qtyRange.max.toFixed(0)} kg)
                    </span>
                  ) : null}
                </label>
                <div style={{ position: 'relative' }}>
                  <input
                    type="number"
                    className="form-input"
                    placeholder={qtyRange.valid ? `Between ${qtyRange.min} and ${qtyRange.max}` : 'Select machine first'}
                    value={newBatchQty}
                    min={qtyRange.valid ? qtyRange.min : undefined}
                    max={qtyRange.valid ? qtyRange.max : undefined}
                    step="0.01"
                    disabled={!selectedMachine || !qtyRange.valid}
                    onChange={(e) => setNewBatchQty(e.target.value)}
                  />
                  <button
                    type="button"
                    style={{
                      position: 'absolute',
                      right: '12px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      fontSize: '10px',
                      fontWeight: 700,
                      color: 'var(--color-primary)',
                      border: 'none',
                      background: 'none',
                      cursor: selectedMachine && qtyRange.valid ? 'pointer' : 'not-allowed',
                      opacity: selectedMachine && qtyRange.valid ? 1 : 0.4,
                    }}
                    disabled={!selectedMachine || !qtyRange.valid}
                    onClick={applyMaxQty}
                  >
                    MAX
                  </button>
                </div>
              </div>
              <div className="form-group">
                <label className="form-label">Remarks</label>
                <input
                  className="form-input"
                  placeholder="Notes..."
                  value={newBatchRemarks}
                  onChange={(e) => setNewBatchRemarks(e.target.value)}
                />
              </div>
              <button
                className="btn btn-primary btn-full"
                onClick={() => void handleAddBatch()}
                disabled={saving || !selectedMachine || !qtyRange.valid}
                style={{ height: '36px' }}
              >
                {saving ? <LoadingSpinner size={14} /> : 'Save Batch'}
              </button>
            </div>
          </div>
        ) : (
          <div style={{ padding: 12, background: '#fef3c7', borderRadius: 8, fontSize: 12, color: '#92400e' }}>
            No lot weight remaining. Set Lot In with inward DC or reduce existing batches.
          </div>
        )}

        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h4 style={{ fontSize: '13px', fontWeight: 700, margin: 0 }}>
            Active Batches ({batches.length})
          </h4>

          {loading ? (
            <LoadingSpinner />
          ) : batches.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #f1f5f9' }}>
              <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0 }}>No batches created yet.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {batches.map((b) => (
                <div
                  key={b.id}
                  style={{
                    padding: '12px',
                    backgroundColor: 'white',
                    border: '1px solid #e2e8f0',
                    borderRadius: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                        onClick={() => navigate(`/batch-details/${b.batchId}`)}
                        title="View batch detail"
                      >
                        <span
                          style={{
                            fontSize: '11px',
                            fontWeight: 700,
                            color: 'var(--color-primary)',
                            backgroundColor: '#eff6ff',
                            padding: '2px 6px',
                            borderRadius: '4px',
                          }}
                        >
                          {b.batchId}
                        </span>
                        <Navigation size={14} className="text-blue-500" />
                      </div>
                      {b.deliveryChallanNo ? (
                        <div style={{ fontSize: 10, color: '#059669', marginTop: 4, fontWeight: 600 }}>
                          DC: {b.deliveryChallanNo}
                        </div>
                      ) : null}
                      {b.remarks ? (
                        <p style={{ fontSize: '10px', color: '#64748b', margin: '4px 0 0 0' }}>{b.remarks}</p>
                      ) : null}
                    </div>
                    <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: '12px' }}>
                      <p style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>{b.quantity} KG</p>
                      <button
                        onClick={() => b.id && void handleDeleteBatch(b.id)}
                        className="action-btn danger"
                        style={{ padding: '4px' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
