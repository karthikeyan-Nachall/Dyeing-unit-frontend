import { X, FileText, Printer } from 'lucide-react';
import type { LabCard } from '../types/types';
import LabCardDocument from './LabCardDocument';
import { exportLabCardToPdf } from '../utils/labCardPdf';

interface LabCardPreviewModalProps {
  card: LabCard | null;
  onClose: () => void;
  addToast: (type: 'success' | 'error', message: string) => void;
  onPdfGenerated?: (id: number) => void;
}

export default function LabCardPreviewModal({
  card,
  onClose,
  addToast,
  onPdfGenerated,
}: LabCardPreviewModalProps) {
  if (!card) return null;

  const handleDownloadPdf = async () => {
    await exportLabCardToPdf(card, addToast);
    if (card.id) {
      onPdfGenerated?.(card.id);
    }
  };

  return (
    <div
      className="modal-overlay"
      style={{
        position: 'fixed',
        inset: 0,
        background: 'rgba(0,0,0,0.55)',
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
      onClick={onClose}
    >
      <div
        className="modal-content"
        style={{
          background: '#fff',
          borderRadius: 8,
          width: '100%',
          maxWidth: 900,
          maxHeight: '92vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0,0,0,0.15)',
        }}
        onClick={(e) => e.stopPropagation()}
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            padding: '14px 20px',
            borderBottom: '1px solid #e2e8f0',
          }}
        >
          <h2 style={{ margin: 0, fontSize: 17, fontWeight: 700 }}>
            Lab Card Preview — {card.labCardNo}
          </h2>
          <button
            type="button"
            onClick={onClose}
            className="action-btn"
            aria-label="Close"
          >
            <X size={22} />
          </button>
        </div>

        <div
          style={{
            overflow: 'auto',
            padding: 20,
            flex: 1,
            background: '#e2e8f0',
          }}
        >
          <LabCardDocument card={card} id="lab-card-preview-root" />
        </div>

        <div
          style={{
            padding: '14px 20px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: 10,
            background: '#fff',
          }}
        >
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => window.print()}
          >
            <Printer size={16} /> Print
          </button>
          <button
            type="button"
            className="btn btn-primary"
            onClick={() => void handleDownloadPdf()}
          >
            <FileText size={16} /> Download PDF
          </button>
        </div>
      </div>
    </div>
  );
}
