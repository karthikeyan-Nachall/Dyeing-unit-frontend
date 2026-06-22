import { Eye, FileSpreadsheet, FileText, Printer, X, Layers } from 'lucide-react';
import { Select } from './ui/select';
import LoadingSpinner from './LoadingSpinner';
import type { ColorMaster, CustomerMaster, Order, ProcessRoute, FinishRoute } from '../types/types';
import { ENQUIRY_STATUS } from '../types/types';
import RateCalculatorPreview, { type PreviewStage, type PreviewStageItem } from './RateCalculatorPreview';
import {
  lineAmountFromRecipeItem,
  chemicalDyeTotalsFromRecipe,
} from '../utils/quotationRecipeTotals';
import {
  colorNamesForOrder,
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
  type QuotationExportToast,
} from '../utils/orderQuotationExport';
import { formatCurrency } from '../utils/utils';

type Props = {
  order: Order | null;
  onClose: () => void;
  customers: CustomerMaster[];
  colors: ColorMaster[];
  processRoutes: ProcessRoute[];
  finishRoutes: FinishRoute[];
  addToast: QuotationExportToast;
  itemStatus?: number;
  onStatusChange?: (status: number) => void | Promise<void>;
  statusUpdating?: boolean;
  showStatusControl?: boolean;
};

const QUOTATION_STATUS_OPTIONS = [
  { value: 5, label: 'Draft' },
  { value: 6, label: 'Sent' },
  { value: 7, label: 'Approved' },
] as const;

/**
 * Same quotation recipe preview + PDF/Excel/Print actions as Order Management
 * customer quotation modal footer.
 */
export default function QuotationRecipePreviewModal({
  order,
  onClose,
  customers,
  colors,
  processRoutes,
  finishRoutes,
  addToast,
  itemStatus = 5,
  onStatusChange,
  statusUpdating = false,
  showStatusControl = false,
}: Props) {
  if (!order) return null;

  const savedRecipe = (order.recipe as Record<string, unknown>[]) || [];
  const savedBreakdown = (order.costBreakdown as Record<string, unknown>[]) || [];
  const { totalChemicalCost, totalDyeCost } = chemicalDyeTotalsFromRecipe(savedRecipe);

  const computedStages: PreviewStage[] = savedRecipe.map((stage, idx) => {
    const breakdown =
      savedBreakdown.find((cb) => cb.stage === stage.stageName) || savedBreakdown[idx];

    const rawItems = (stage.items as Record<string, unknown>[]) || [];
    const items: PreviewStageItem[] = rawItems.map((item, i) => ({
      id: String((item as { id?: string }).id ?? `it-${idx}-${i}`),
      type: String((item as { type?: string }).type ?? ''),
      itemName: String((item as { itemName?: string }).itemName ?? '—'),
      percentage: (item as { percentage?: number | string }).percentage ?? 0,
      quantity: (item as { quantity?: number | string }).quantity ?? 0,
      rate: (item as { rate?: number | string }).rate ?? 0,
      amount: lineAmountFromRecipeItem(item),
    }));

    return {
      id: (stage.id as string) || String(idx),
      stageName: String(stage.stageName ?? ''),
      stageTotal: Number(breakdown?.cost || 0),
      items,
    };
  });

  const customerName =
    order.customer?.customerName ||
    customers.find((c) => c.customerId === order.customerId)?.customerName ||
    'N/A';
  
  const dyeingRate = Number(order.calculatedRate ?? order.totalCost ?? 0);
  const totalRate = dyeingRate;
  const displayStatus = itemStatus >= 7 ? 7 : itemStatus >= 6 ? 6 : 5;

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
            <Eye size={20} color="var(--color-primary)" /> View Quotation Recipe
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
            display: 'flex',
            flexWrap: 'wrap',
            gap: '16px',
          }}
        >
          {order.orderNo != null && (
            <div>
              <span style={{ color: '#64748b' }}>Quotation no:</span>{' '}
              <strong>{order.orderNo}</strong>
            </div>
          )}
          {order.enquiryId != null && (
            <div>
              <span style={{ color: '#64748b' }}>Enquiry ref:</span>{' '}
              <strong>ENQ{10000 + Number(order.enquiryId)}-{order.enquiryItem?.lineNo || '1'}</strong>
            </div>
          )}
          <div>
            <span style={{ color: '#64748b' }}>Lot Status:</span>{' '}
            <strong style={{ color: 'var(--color-primary)' }}>{order.enquiryItem?.lotStatus || 'Pending'}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Current Status:</span>{' '}
            {showStatusControl && onStatusChange ? (
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8, marginLeft: 4 }}>
                <Select
                  value={String(displayStatus)}
                  onValueChange={(val) => void onStatusChange(Number(val))}
                  disabled={statusUpdating}
                  options={QUOTATION_STATUS_OPTIONS.map((o) => ({
                    value: String(o.value),
                    label: o.label,
                  }))}
                  className="workflow-status-select"
                />
                {statusUpdating ? <LoadingSpinner size={14} /> : null}
              </span>
            ) : (
              <strong>
                {ENQUIRY_STATUS[order.enquiryItem?.status as keyof typeof ENQUIRY_STATUS] ||
                  QUOTATION_STATUS_OPTIONS.find((o) => o.value === displayStatus)?.label ||
                  '—'}
              </strong>
            )}
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Version:</span>{' '}
            <strong>V{order.quotationVersion ?? 1}</strong>
          </div>
          <div>
            <span style={{ color: '#64748b' }}>Total rate:</span>{' '}
            <strong>{formatCurrency(totalRate)}</strong>
          </div>
        </div>


        <div style={{ overflowY: 'auto', padding: '16px', flex: 1, background: '#f8fafc' }}>

          {/* Detailed Routes Section */}
          {(order.processRouteIds?.length || 0) + (order.finishRouteIds?.length || 0) > 0 && (
            <div style={{ marginTop: '24px', background: '#fff', borderRadius: '8px', border: '1px solid #e2e8f0', overflow: 'hidden' }}>
              <div style={{ padding: '10px 16px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0', display: 'flex', alignItems: 'center', gap: 8 }}>
                <Layers size={16} className="text-primary" />
                <h4 style={{ margin: 0, fontSize: '14px', fontWeight: 700 }}>Routes & Stage-wise Rates</h4>
              </div>
              <div style={{ padding: '16px' }}>
                <table className="data-table" style={{ width: '100%', fontSize: '13px' }}>
                  <thead>
                    <tr>
                      <th>Kind</th>
                      <th>Route Name</th>
                      <th style={{ textAlign: 'right' }}>Base Rate</th>
                      <th style={{ textAlign: 'right' }}>Confirmed Rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {order.processRouteIds?.map((id) => {
                      const r = (processRoutes || []).find((x) => Number(x.routeId) === Number(id));
                      const conf = order.quotationRouteConfirmedRates?.find(cr => cr.kind === 'process' && Number(cr.routeId) === Number(id))?.confirmedRate;
                      return (
                        <tr key={`p-${id}`}>
                          <td style={{ color: '#64748b', fontWeight: 600 }}>Process</td>
                          <td style={{ fontWeight: 600 }}>{r?.routeName || id}</td>
                          <td style={{ textAlign: 'right' }}>{formatCurrency(r?.rate || 0)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>
                            {formatCurrency(conf ?? r?.rate ?? 0)}
                          </td>
                        </tr>
                      );
                    })}
                    {order.finishRouteIds?.map((id) => {
                      const r = (finishRoutes || []).find((x) => Number(x.routeId) === Number(id));
                      const conf = order.quotationRouteConfirmedRates?.find(cr => cr.kind === 'finish' && Number(cr.routeId) === Number(id))?.confirmedRate;
                      return (
                        <tr key={`f-${id}`}>
                          <td style={{ color: '#64748b', fontWeight: 600 }}>Finish</td>
                          <td style={{ fontWeight: 600 }}>{r?.routeName || id}</td>
                          <td style={{ textAlign: 'right' }}>{formatCurrency(r?.rate || 0)}</td>
                          <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>
                            {formatCurrency(conf ?? r?.rate ?? 0)}
                          </td>
                        </tr>
                      );
                    })}
                    {/* Add Dyeing row from MLR Calculation */}
                    <tr key="dyeing-mlr-row">
                      <td style={{ color: '#64748b', fontWeight: 600 }}>chemical and dye</td>
                      <td style={{ fontWeight: 600 }}>dyeing</td>
                      <td style={{ textAlign: 'right' }}>{formatCurrency(order.calculatedRate ?? order.totalCost)}</td>
                      <td style={{ textAlign: 'right', fontWeight: 700, color: 'var(--color-success)' }}>
                        {formatCurrency(order.calculatedRate ?? order.totalCost)}
                      </td>
                    </tr>
                  </tbody>
                  <tfoot>
                    <tr style={{ borderTop: '2px solid #e2e8f0', background: '#f8fafc' }}>
                      <th colSpan={3} style={{ textAlign: 'right', padding: '12px' }}>Total Amount</th>
                      <th style={{ textAlign: 'right', padding: '12px', fontSize: '15px', color: 'var(--color-primary)' }}>
                        {formatCurrency(totalRate)}
                      </th>
                    </tr>
                  </tfoot>
                </table>
              </div>
            </div>
          )}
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
            onClick={() => void exportOrderQuotationToPdf(order, customers, colors, addToast)}
          >
            <FileText size={16} /> Export PDF
          </button>
          <button
            type="button"
            className="btn btn-success"
            onClick={() => exportOrderQuotationToExcel(order, customers, colors, addToast)}
          >
            <FileSpreadsheet size={16} /> Export Excel
          </button>
          <button type="button" className="btn btn-secondary" onClick={() => window.print()}>
            <Printer size={16} /> Print
          </button>
        </div>
      </div>
    </div>
  );
}
