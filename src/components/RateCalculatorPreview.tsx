import React from 'react';
import { formatCurrency, formatNumber } from '../utils/utils';

export interface PreviewStageItem {
  id: string;
  type: string;
  itemName: string;
  percentage: number | string;
  quantity: number | string;
  rate: number | string;
  amount: number;
}

export interface PreviewStage {
  id: string;
  stageName: string;
  items: PreviewStageItem[];
  stageTotal: number;
}

interface RateCalculatorPreviewProps {
  customerName: string;
  colorName: string;
  labName: string;
  computedStages: PreviewStage[];
  totalChemicalCost: number;
  totalDyeCost: number;
  grandTotal: number;
}

export default function RateCalculatorPreview({
  customerName,
  colorName,
  labName,
  computedStages,
  totalChemicalCost,
  totalDyeCost,
  grandTotal,
}: RateCalculatorPreviewProps) {
  return (
    <div style={{ padding: '24px', background: '#fff', maxWidth: '900px', margin: '0 auto', fontSize: '13px' }}>
      
      {/* Header Info */}
      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '24px', paddingBottom: '16px', borderBottom: '2px solid #1a3a6b' }}>
        <div>
          <h2 style={{ fontSize: '20px', color: '#1a3a6b', margin: '0 0 8px 0' }}>Rate Calculation Recipe</h2>
          <p style={{ margin: '4px 0', color: '#475569' }}><strong>Customer:</strong> {customerName || 'N/A'}</p>
          <p style={{ margin: '4px 0', color: '#475569' }}><strong>Color / Lab:</strong> {colorName || labName || 'N/A'}</p>
        </div>
      </div>

      {/* Grid Layout */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', border: '1px solid #cbd5e1' }}>
          <thead>
            <tr style={{ background: '#f1f5f9' }}>
              <th style={{ padding: '10px 12px', border: '1px solid #cbd5e1', textAlign: 'left', fontWeight: 'bold' }}>Stage / Type</th>
              <th style={{ padding: '10px 12px', border: '1px solid #cbd5e1', textAlign: 'left', fontWeight: 'bold' }}>Item Name</th>
              <th style={{ padding: '10px 12px', border: '1px solid #cbd5e1', textAlign: 'center', fontWeight: 'bold', width: '80px' }}>%</th>
              <th style={{ padding: '10px 12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold', width: '100px' }}>Qty (KG)</th>
              <th style={{ padding: '10px 12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold', width: '100px' }}>Rate (₹)</th>
              <th style={{ padding: '10px 12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold', width: '120px' }}>Amount (₹)</th>
            </tr>
          </thead>
          <tbody>
            {computedStages.map((stage, sIdx) => {
              if (stage.items.length === 0) return null;
              
              return (
                <React.Fragment key={stage.id}>
                  {/* Stage Header Row */}
                  <tr style={{ background: '#e2e8f0' }}>
                    <td colSpan={6} style={{ padding: '8px 12px', border: '1px solid #cbd5e1', fontWeight: 'bold', color: '#0f172a' }}>
                      {sIdx + 1}. {stage.stageName}
                    </td>
                  </tr>
                  
                  {/* Stage Items */}
                  {stage.items.map((item) => (
                    <tr key={item.id}>
                      <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', color: '#475569', textTransform: 'capitalize' }}>
                        {item.type}
                      </td>
                      <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', fontWeight: 500, color: '#334155' }}>
                        {item.itemName || '—'}
                      </td>
                      <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', textAlign: 'center', color: '#64748b' }}>
                        {item.percentage || '—'}
                      </td>
                      <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', textAlign: 'right', color: '#475569' }}>
                        {item.quantity || '0.00'}
                      </td>
                      <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', textAlign: 'right', color: '#475569' }}>
                        {item.rate || '0.00'}
                      </td>
                      <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 600, color: '#0f172a' }}>
                        {formatCurrency(item.amount)}
                      </td>
                    </tr>
                  ))}
                  
                  {/* Stage Total Row */}
                  <tr style={{ background: '#f8fafc' }}>
                    <td colSpan={5} style={{ padding: '8px 12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 600, color: '#334155' }}>
                      {stage.stageName} Total Flow
                    </td>
                    <td style={{ padding: '8px 12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold', color: '#0f172a' }}>
                      {formatCurrency(stage.stageTotal)}
                    </td>
                  </tr>
                </React.Fragment>
              );
            })}
            
            {/* If zero stages have items */}
            {computedStages.every(s => s.items.length === 0) && (
              <tr>
                <td colSpan={6} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
                  No items configured.
                </td>
              </tr>
            )}
          </tbody>
          
          {/* Global Footer Totals */}
          {computedStages.some(s => s.items.length > 0) && (
            <tfoot>
              <tr>
                <th colSpan={5} style={{ padding: '12px 12px 4px 12px', textAlign: 'right', color: '#64748b', fontWeight: 'normal', border: '1px solid #cbd5e1' }}>Chemical Total</th>
                <th style={{ padding: '12px 12px 4px 12px', textAlign: 'right', color: '#475569', border: '1px solid #cbd5e1' }}>{formatCurrency(totalChemicalCost)}</th>
              </tr>
              <tr>
                <th colSpan={5} style={{ padding: '4px 12px', textAlign: 'right', color: '#64748b', fontWeight: 'normal', border: '1px solid #cbd5e1', borderTop: 'none' }}>Dye Total</th>
                <th style={{ padding: '4px 12px', textAlign: 'right', color: '#475569', border: '1px solid #cbd5e1', borderTop: 'none' }}>{formatCurrency(totalDyeCost)}</th>
              </tr>
              <tr style={{ background: '#fef3c7' }}>
                <th colSpan={5} style={{ padding: '12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold', color: '#92400e', fontSize: '14px' }}>
                  Grand Total Cost
                </th>
                <th style={{ padding: '12px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold', color: '#92400e', fontSize: '14px' }}>
                  {formatCurrency(grandTotal)}
                </th>
              </tr>
            </tfoot>
          )}
        </table>
      </div>
    </div>
  );
}
