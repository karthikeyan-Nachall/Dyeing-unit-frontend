import { Eye, FileText, X } from 'lucide-react';
import type { MlrRecipeHistory } from '../types/types';
import RateCalculatorPreview, { type PreviewStage, type PreviewStageItem } from './RateCalculatorPreview';
import { formatCurrency } from '../utils/utils';
import {
  buildMlrHistoryPdfStages,
  exportMlrHistoryToPdf,
  type QuotationExportToast,
} from '../utils/mlrHistoryPdf';

type Props = {
  row: MlrRecipeHistory | null;
  onClose: () => void;
  addToast: QuotationExportToast;
};

export default function MlrHistoryPreviewModal({ row, onClose, addToast }: Props) {
  if (!row) return null;

  const { computedStages: pdfStages, totalChemicalCost, totalDyeCost, grandTotal } =
    buildMlrHistoryPdfStages(row);

  const computedStages: PreviewStage[] = pdfStages.map((s, sIdx) => ({
    id: `st-${sIdx}`,
    stageName: s.stageName,
    stageTotal: s.stageTotal,
    items: s.items.map((it, iIdx): PreviewStageItem => ({
      id: `it-${sIdx}-${iIdx}`,
      type: it.type ?? '',
      itemName: it.itemName ?? '—',
      percentage: it.percentage ?? 0,
      quantity: it.quantity ?? 0,
      rate: it.rate ?? 0,
      amount: it.amount ?? 0,
    })),
  }));

  return (
    <div
      className="modal-overlay"
      style={{
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        background: 'rgba(0,0,0,0.5)',
        zIndex: 1100,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        padding: '24px',
      }}
      onClick={onClose}
    >
      <div
        className="modal-content"
        style={{
          background: '#fff',
          borderRadius: '8px',
          width: '100%',
          maxWidth: '1000px',
          maxHeight: '90vh',
          display: 'flex',
          flexDirection: 'column',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)',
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
          <h2
            style={{
              margin: 0,
              fontSize: '18px',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
            }}
          >
            <Eye size={20} color="var(--color-primary)" /> MLR / Master Recipe Preview
          </h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'transparent',
              border: 'none',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              color: '#64748b',
            }}
            aria-label="Close"
          >
            <X size={24} />
          </button>
        </div>

        <div
          style={{
            padding: '12px 24px',
            fontSize: 13,
            color: '#334155',
            borderBottom: '1px solid #f1f5f9',
            background: '#fcfdfe',
            display: 'grid',
            gap: 6,
            whiteSpace: 'nowrap',
            overflowX: 'auto',
          }}
        >
          <div>
            <span style={{ color: '#64748b' }}>Company:</span>{' '}
            <strong>{row.companyName || '—'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Fabric:</span>{' '}
            <strong>{row.fabricName || '—'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Color:</span>{' '}
            <strong>{row.colorName || '—'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>MLR:</span>{' '}
            <strong>{row.mlrCode || '—'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Total:</span>{' '}
            <strong>{formatCurrency(grandTotal)}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Saved:</span>{' '}
            <strong>{row.createdAt ? new Date(row.createdAt).toLocaleString('en-IN') : '—'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Saved by:</span>{' '}
            <strong>{row.createdBy || '—'}</strong>
          </div>
        </div>

        <div style={{ overflowY: 'auto', padding: '16px', flex: 1, background: '#f8fafc' }}>
          <RateCalculatorPreview
            customerName={row.companyName || '—'}
            colorName={row.colorName || '—'}
            labCode={row.mlrCode || 'N/A'}
            computedStages={computedStages}
            totalChemicalCost={totalChemicalCost}
            totalDyeCost={totalDyeCost}
            grandTotal={grandTotal}
          />
        </div>

        <div
          style={{
            padding: '16px 24px',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            flexWrap: 'wrap',
            gap: '12px',
            background: '#fff',
            borderRadius: '0 0 8px 8px',
          }}
        >
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() =>
              exportMlrHistoryToPdf(
                row,
                computedStages,
                { totalChemicalCost, totalDyeCost, grandTotal },
                addToast,
              )
            }
          >
            <FileText size={16} /> Download PDF
          </button>
        </div>
      </div>
    </div>
  );
}
