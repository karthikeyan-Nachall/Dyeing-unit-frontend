import { X, FileText } from 'lucide-react';
import type { DeliveryContext } from '../utils/deliveryInvoiceExport';
import { formatExportNumber } from '../utils/orderQuotationExport';

type Props = {
  context: DeliveryContext | null;
  onClose: () => void;
};

function formatCurrency(amount?: number | null): string {
  return new Intl.NumberFormat('en-IN', {
    style: 'currency',
    currency: 'INR',
  }).format(Number(amount) || 0);
}

export default function DeliveryInvoicePreviewModal({ context, onClose }: Props) {
  if (!context) return null;

  const invoiceNo = context.invoice?.invoiceNo ?? '—';
  const invoiceDate = context.invoice?.createdAt
    ? new Date(context.invoice.createdAt).toLocaleDateString('en-GB')
    : new Date().toLocaleDateString('en-GB');

  return (
    <div className="modal-overlay" onClick={onClose}>
      <div
        className="modal-content"
        style={{ maxWidth: 920, width: '96vw', maxHeight: '90vh', display: 'flex', flexDirection: 'column' }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div className="modal-header-leading">
            <FileText size={20} color="var(--color-primary)" />
            <div className="modal-header-text">
              <h2 className="modal-title">Invoice Preview</h2>
              <p className="modal-subtitle">{invoiceNo}</p>
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body" style={{ overflowY: 'auto' }}>
          <div style={{ textAlign: 'center', marginBottom: 20 }}>
            <h3 style={{ margin: '0 0 4px', fontSize: 18 }}>{context.companyName ?? 'Company'}</h3>
            {context.companyAddress ? (
              <p style={{ margin: 0, fontSize: 13, color: '#64748b' }}>{context.companyAddress}</p>
            ) : null}
            <p style={{ margin: '12px 0 0', fontWeight: 700, letterSpacing: 1 }}>TAX INVOICE</p>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16, marginBottom: 20, fontSize: 13 }}>
            <div>
              <strong style={{ display: 'block', marginBottom: 6, color: '#64748b', fontSize: 11, textTransform: 'uppercase' }}>From</strong>
              <div>{context.companyName}</div>
              <div style={{ color: '#64748b' }}>{context.companyAddress || '—'}</div>
            </div>
            <div>
              <strong style={{ display: 'block', marginBottom: 6, color: '#64748b', fontSize: 11, textTransform: 'uppercase' }}>To</strong>
              <div>{context.customerName || 'Customer'}</div>
              <div style={{ color: '#64748b' }}>{context.customerAddress || '—'}</div>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: 10, marginBottom: 20, fontSize: 13 }}>
            <div><span style={{ color: '#64748b' }}>Invoice no:</span> <strong>{invoiceNo}</strong></div>
            <div><span style={{ color: '#64748b' }}>Date:</span> <strong>{invoiceDate}</strong></div>
            <div><span style={{ color: '#64748b' }}>Enquiry:</span> <strong>{context.enquiryRef}</strong></div>
            <div><span style={{ color: '#64748b' }}>Sub ID:</span> <strong>{context.enquirySubRef}</strong></div>
            <div><span style={{ color: '#64748b' }}>Order:</span> <strong>{context.orderNo ?? '—'}</strong></div>
            <div><span style={{ color: '#64748b' }}>Lab card:</span> <strong>{context.labCardNo ?? '—'}</strong></div>
            <div><span style={{ color: '#64748b' }}>PO:</span> <strong>{context.purchaseOrderNumber ?? '—'}</strong></div>
            <div><span style={{ color: '#64748b' }}>Delivery DC:</span> <strong>{context.deliveryChallanNumbers || '—'}</strong></div>
          </div>

          <table className="data-table erp-data-table" style={{ width: '100%', marginBottom: 16, fontSize: 13 }}>
            <thead>
              <tr>
                <th>Fabric</th>
                <th>Color</th>
                <th>Process routes</th>
                <th>Finish routes</th>
                <th style={{ textAlign: 'right' }}>Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td>{context.fabricType ?? '—'}</td>
                <td>{context.colorName ?? '—'}</td>
                <td>{context.processRoutes ?? '—'}</td>
                <td>{context.finishRoutes ?? '—'}</td>
                <td style={{ textAlign: 'right', fontWeight: 700 }}>{formatCurrency(context.totalAmount)}</td>
              </tr>
            </tbody>
          </table>

          {context.batches.length > 0 ? (
            <table className="data-table erp-data-table" style={{ width: '100%', marginBottom: 16, fontSize: 12 }}>
              <thead>
                <tr>
                  <th>Batch</th>
                  <th>Challan</th>
                  <th>Qty (kg)</th>
                  <th style={{ textAlign: 'right' }}>Line amount</th>
                </tr>
              </thead>
              <tbody>
                {context.batches.map((b) => (
                  <tr key={b.batchId}>
                    <td>{b.batchId}</td>
                    <td>{b.deliveryChallanNo ?? '—'}</td>
                    <td>{formatExportNumber(Number(b.quantity ?? 0))}</td>
                    <td style={{ textAlign: 'right' }}>{formatCurrency(b.lineAmount)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : null}

          <div style={{ padding: 12, background: '#f8fafc', borderRadius: 8, border: '1px solid #e2e8f0' }}>
            <div style={{ fontWeight: 700, fontSize: 15, marginBottom: 6 }}>
              Total: {formatCurrency(context.totalAmount)}
            </div>
            <div style={{ fontSize: 13, color: '#475569' }}>
              {context.amountInWords ?? '—'}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
