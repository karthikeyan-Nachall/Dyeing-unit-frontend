import { useEffect, useState, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { X, Plus, Trash2, Save, AlertCircle, CheckCircle2, Navigation } from 'lucide-react';
import { batchService } from '../services/api';
import LoadingSpinner from './LoadingSpinner';
import { useToast } from './Toast';

interface Batch {
  id?: number;
  batchId: string;
  enquiryItemId: number;
  quantity: number;
  status: string;
  remarks?: string;
  createdAt?: string;
}

interface Props {
  onClose: () => void;
  enquiryItemId: number;
  totalQuantity: number;
  jobId: string;
}

export default function BatchManagementPanel({ onClose, enquiryItemId, totalQuantity, jobId }: Props) {
  const { addToast } = useToast();
  const navigate = useNavigate();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [newBatchQty, setNewBatchQty] = useState<string>('');
  const [newBatchRemarks, setNewBatchRemarks] = useState('');

  useEffect(() => {
    if (enquiryItemId) {
      loadBatches();
    }
  }, [enquiryItemId]);

  const loadBatches = async () => {
    setLoading(true);
    try {
      const data = await batchService.list(enquiryItemId);
      setBatches(data);
    } catch {
      addToast('error', 'Failed to load batches');
    } finally {
      setLoading(false);
    }
  };

  const allocatedQuantity = useMemo(() => {
    return batches.reduce((sum, b) => sum + Number(b.quantity || 0), 0);
  }, [batches]);

  const remainingQuantity = totalQuantity - allocatedQuantity;

  const handleAddBatch = async () => {
    const qty = Number(newBatchQty);
    if (!qty || qty <= 0) {
      addToast('error', 'Please enter a valid quantity');
      return;
    }

    if (qty > remainingQuantity + 0.01) {
      addToast('error', 'Batch quantity exceeds remaining available quantity');
      return;
    }

    setSaving(true);
    try {
      await batchService.create({
        enquiryItemId,
        quantity: qty,
        remarks: newBatchRemarks
      });
      addToast('success', 'Batch created successfully');
      setNewBatchQty('');
      setNewBatchRemarks('');
      await loadBatches();
    } catch {
      addToast('error', 'Failed to create batch');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteBatch = async (id: number) => {
    if (!window.confirm('Are you sure you want to delete this batch?')) return;
    try {
      await batchService.delete(id);
      addToast('success', 'Batch deleted');
      await loadBatches();
    } catch {
      addToast('error', 'Failed to delete batch');
    }
  };

  return (
    <div className="card" style={{ height: '100%', maxHeight: 'none', overflowY: 'auto', padding: '24px' }}>
      <div className="form-panel-header">
        <div>
          <h3 className="form-panel-header__title">Batch Management</h3>
          <span className="form-panel-header__subtitle">{jobId} · Total: {totalQuantity} KG</span>
        </div>
        <button type="button" className="form-panel-header__close action-btn" onClick={onClose} aria-label="Close panel">
          <X size={20} />
        </button>
      </div>

      <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
        {/* Summary */}
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
          <div className="bg-emerald-50 p-3 rounded-lg border border-emerald-100">
            <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#059669', fontWeight: 700 }}>Allocated</span>
            <p style={{ fontSize: '18px', fontWeight: 700, color: '#065f46', margin: 0 }}>{allocatedQuantity.toFixed(2)} KG</p>
          </div>
          <div className="bg-blue-50 p-3 rounded-lg border border-blue-100">
            <span style={{ fontSize: '10px', textTransform: 'uppercase', color: '#2563eb', fontWeight: 700 }}>Remaining</span>
            <p style={{ fontSize: '18px', fontWeight: 700, color: '#1e40af', margin: 0 }}>{Math.max(0, remainingQuantity).toFixed(2)} KG</p>
          </div>
        </div>

        {/* New Batch Form */}
        {remainingQuantity > 0.01 && (
          <div style={{ padding: '16px', border: '2px dashed #e2e8f0', borderRadius: '12px', backgroundColor: '#f8fafc' }}>
            <h4 style={{ fontSize: '13px', fontWeight: 700, margin: '0 0 12px 0', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Plus size={16} /> Create New Batch
            </h4>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="form-group">
                <label className="form-label">Quantity (KG)</label>
                <div style={{ position: 'relative' }}>
                  <input 
                    type="number" 
                    className="form-input" 
                    placeholder="Enter KG..."
                    value={newBatchQty}
                    onChange={(e) => setNewBatchQty(e.target.value)}
                  />
                  <button 
                    style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', fontSize: '10px', fontWeight: 700, color: 'var(--color-primary)', border: 'none', background: 'none', cursor: 'pointer' }}
                    onClick={() => setNewBatchQty(remainingQuantity.toFixed(2))}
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
                onClick={handleAddBatch}
                disabled={saving}
                style={{ height: '36px' }}
              >
                {saving ? <LoadingSpinner size={14} /> : 'Save Batch'}
              </button>
            </div>
          </div>
        )}

        {/* List */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
          <h4 style={{ fontSize: '13px', fontWeight: 700, margin: 0 }}>Active Batches ({batches.length})</h4>
          
          {loading ? (
            <LoadingSpinner />
          ) : batches.length === 0 ? (
            <div style={{ textAlign: 'center', padding: '24px', backgroundColor: '#f8fafc', borderRadius: '12px', border: '1px solid #f1f5f9' }}>
              <p style={{ fontSize: '12px', color: '#94a3b8', margin: 0 }}>No batches created yet.</p>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
              {batches.map((b) => (
                <div key={b.id} style={{ padding: '12px', backgroundColor: 'white', border: '1px solid #e2e8f0', borderRadius: '10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <div>
                    <div 
                      style={{ display: 'flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                      onClick={() => navigate(`/batch-details/${b.batchId}`)}
                      title="View Detailed Batch Record"
                    >
                      <span style={{ fontSize: '11px', fontWeight: 700, color: 'var(--color-primary)', backgroundColor: '#eff6ff', padding: '2px 6px', borderRadius: '4px' }}>
                        {b.batchId}
                      </span>
                      <Navigation size={14} className="text-blue-500" />
                    </div>
                    {b.remarks && <p style={{ fontSize: '10px', color: '#64748b', margin: '4px 0 0 0' }}>{b.remarks}</p>}
                  </div>
                  <div style={{ textAlign: 'right', display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <p style={{ fontSize: '14px', fontWeight: 700, margin: 0 }}>{b.quantity} KG</p>
                    <button 
                      onClick={() => b.id && handleDeleteBatch(b.id)}
                      className="action-btn danger"
                      style={{ padding: '4px' }}
                    >
                      <Trash2 size={14} />
                    </button>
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
