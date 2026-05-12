import { useEffect, useState, useMemo } from 'react';
import { X, Plus, Trash2, Save, Calculator, AlertCircle, CheckCircle2 } from 'lucide-react';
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
  isOpen: boolean;
  onClose: () => void;
  enquiryItemId: number;
  totalQuantity: number;
  jobId: string;
}

export default function BatchManagementSidebar({ isOpen, onClose, enquiryItemId, totalQuantity, jobId }: Props) {
  const { addToast } = useToast();
  const [batches, setBatches] = useState<Batch[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  
  const [newBatchQty, setNewBatchQty] = useState<string>('');
  const [newBatchRemarks, setNewBatchRemarks] = useState('');

  useEffect(() => {
    if (isOpen && enquiryItemId) {
      loadBatches();
    }
  }, [isOpen, enquiryItemId]);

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

    if (qty > remainingQuantity + 0.01) { // 0.01 for floating point safety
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

  if (!isOpen) return null;

  return (
    <div className={`fixed inset-0 z-50 flex justify-end transition-opacity duration-300 ${isOpen ? 'opacity-100' : 'opacity-0 pointer-events-none'}`}>
      {/* Backdrop */}
      <div className="absolute inset-0 bg-slate-900/40 backdrop-blur-sm" onClick={onClose} />
      
      {/* Sidebar */}
      <div className={`relative w-[450px] h-full bg-white shadow-2xl flex flex-col transform transition-transform duration-300 ease-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
        {/* Header */}
        <div className="p-4 border-b flex items-center justify-between bg-slate-50">
          <div>
            <h2 className="text-lg font-bold text-slate-800">Batch Management</h2>
            <p className="text-xs text-slate-500 font-medium">{jobId} · Total: {totalQuantity} KG</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-slate-200 rounded-full transition-colors text-slate-500">
            <X size={20} />
          </button>
        </div>

        {/* Content */}
        <div className="flex-1 overflow-y-auto p-4 space-y-6">
          {/* Summary Card */}
          <div className="grid grid-cols-2 gap-3">
            <div className="bg-emerald-50 p-3 rounded-xl border border-emerald-100">
              <span className="text-[10px] uppercase tracking-wider text-emerald-600 font-bold">Allocated</span>
              <p className="text-xl font-bold text-emerald-700">{allocatedQuantity.toFixed(2)} <span className="text-sm font-normal">KG</span></p>
            </div>
            <div className={`p-3 rounded-xl border ${remainingQuantity <= 0 ? 'bg-slate-50 border-slate-200' : 'bg-blue-50 border-blue-100'}`}>
              <span className={`text-[10px] uppercase tracking-wider font-bold ${remainingQuantity <= 0 ? 'text-slate-500' : 'text-blue-600'}`}>Remaining</span>
              <p className={`text-xl font-bold ${remainingQuantity <= 0 ? 'text-slate-600' : 'text-blue-700'}`}>{Math.max(0, remainingQuantity).toFixed(2)} <span className="text-sm font-normal">KG</span></p>
            </div>
          </div>

          {/* New Batch Form */}
          {remainingQuantity > 0.01 && (
            <div className="card bg-slate-50 border-dashed border-2 border-slate-300 p-4">
              <h3 className="text-sm font-bold text-slate-700 mb-3 flex items-center gap-2">
                <Plus size={16} /> Create New Batch
              </h3>
              <div className="space-y-3">
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase ml-1">Quantity (KG)</label>
                  <div className="relative">
                    <input 
                      type="number" 
                      className="form-input pr-10" 
                      placeholder="Enter quantity..."
                      value={newBatchQty}
                      onChange={(e) => setNewBatchQty(e.target.value)}
                      max={remainingQuantity}
                    />
                    <button 
                      className="absolute right-2 top-1/2 -translate-y-1/2 text-[10px] font-bold text-blue-600 hover:underline"
                      onClick={() => setNewBatchQty(remainingQuantity.toFixed(2))}
                    >
                      MAX
                    </button>
                  </div>
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-500 uppercase ml-1">Remarks</label>
                  <textarea 
                    className="form-input min-h-[60px] text-xs" 
                    placeholder="Batch specific instructions..."
                    value={newBatchRemarks}
                    onChange={(e) => setNewBatchRemarks(e.target.value)}
                  />
                </div>
                <button 
                  className="btn-primary w-full py-2.5 flex items-center justify-center gap-2 shadow-lg shadow-blue-200"
                  onClick={handleAddBatch}
                  disabled={saving}
                >
                  {saving ? <LoadingSpinner size={16} /> : <><Save size={18} /> Create Batch</>}
                </button>
              </div>
            </div>
          )}

          {/* Batches List */}
          <div className="space-y-3">
            <h3 className="text-sm font-bold text-slate-700 flex items-center justify-between">
              Active Batches <span className="badge badge-info text-[10px]">{batches.length}</span>
            </h3>
            
            {loading ? (
              <LoadingSpinner />
            ) : batches.length === 0 ? (
              <div className="text-center py-10 bg-slate-50 rounded-xl border border-slate-100">
                <AlertCircle size={32} className="mx-auto text-slate-300 mb-2" />
                <p className="text-sm text-slate-400">No batches created yet.</p>
              </div>
            ) : (
              <div className="space-y-3">
                {batches.map((b) => (
                  <div key={b.id} className="group bg-white border border-slate-200 rounded-xl p-3 hover:border-blue-300 hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-blue-700 bg-blue-50 px-2 py-0.5 rounded">
                          {b.batchId}
                        </span>
                        <CheckCircle2 size={14} className="text-emerald-500" />
                      </div>
                      <button 
                        onClick={() => b.id && handleDeleteBatch(b.id)}
                        className="p-1.5 text-slate-400 hover:text-rose-500 hover:bg-rose-50 rounded-lg opacity-0 group-hover:opacity-100 transition-all"
                      >
                        <Trash2 size={16} />
                      </button>
                    </div>
                    <div className="flex items-end justify-between">
                      <div>
                        {b.remarks && <p className="text-[11px] text-slate-500 italic mb-2 line-clamp-1">"{b.remarks}"</p>}
                        <span className="text-[10px] text-slate-400">Created {new Date(b.createdAt || '').toLocaleDateString()}</span>
                      </div>
                      <div className="text-right">
                        <p className="text-lg font-bold text-slate-700">{b.quantity} <span className="text-xs font-normal">KG</span></p>
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="p-4 border-t bg-slate-50 text-center">
           <button 
             onClick={onClose}
             className="text-sm font-bold text-slate-500 hover:text-slate-800"
           >
             Close Panel
           </button>
        </div>
      </div>
    </div>
  );
}
