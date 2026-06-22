import { X, FileText, Printer } from 'lucide-react';
import type { JobCardExportData } from '../utils/jobCardExport';
import { exportJobCardToPdf } from '../utils/jobCardExport';

type Props = {
  data: JobCardExportData | null;
  onClose: () => void;
  addToast: (type: 'success' | 'error', message: string) => void;
};

export default function JobCardPreviewModal({ data, onClose, addToast }: Props) {
  if (!data) return null;

  const handlePrint = () => {
    window.print();
  };

  return (
    <div
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
      onClick={onClose}
    >
      <div
        className="modal-content job-card-preview-modal"
        style={{
          background: '#fff',
          borderRadius: 8,
          width: '100%',
          maxWidth: 720,
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.1)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '16px 24px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 16, fontWeight: 700 }}>Job card — {data.batchId}</h2>
          <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
            <button type="button" className="action-btn" title="Download PDF" onClick={() => void exportJobCardToPdf(data, addToast)}>
              <FileText size={16} />
            </button>
            <button type="button" className="action-btn" title="Print" onClick={handlePrint}>
              <Printer size={16} />
            </button>
            <button type="button" className="action-btn" onClick={onClose} aria-label="Close">
              <X size={18} />
            </button>
          </div>
        </div>
        <div style={{ padding: 24, overflowY: 'auto' }} className="batch-job-card-sheet">
          <h3 style={{ margin: '0 0 16px', fontSize: 18 }}>Production job card</h3>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12, fontSize: 13 }}>
            {[
              ['Batch number', data.batchId],
              ['Enquiry', data.enquiryRef || '—'],
              ['Company', data.companyName || '—'],
              ['Batch status', data.status || '—'],
              ['Quantity', data.quantity != null ? `${data.quantity} KG` : '—'],
              ['Fabric / color', [data.fabricName, data.colorName].filter(Boolean).join(' / ') || '—'],
              ['Handled by', data.assignee || '—'],
              ['Inward weight', data.inwardWeight || '—'],
              ['Quotation', data.quotationNo || '—'],
              ['Production order', data.productionOrderNo || '—'],
              ['PO number', data.poNumber || '—'],
              ['Delivery DC', data.deliveryChallanNo || '—'],
              ['Machine', data.machineLine || '—'],
              ['Process routes', data.processRoutes || '—'],
              ['Finish routes', data.finishRoutes || '—'],
            ].map(([label, value]) => (
              <div key={label}>
                <div style={{ fontSize: 10, color: '#64748b', textTransform: 'uppercase', fontWeight: 700 }}>{label}</div>
                <div style={{ fontWeight: 600, marginTop: 2 }}>{value}</div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
