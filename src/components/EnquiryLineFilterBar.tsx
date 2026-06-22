import { useMemo } from 'react';
import LoadingSpinner from './LoadingSpinner';
import { Select } from './ui/select';
import type { Enquiry } from '../types/types';
import { formatEnquiryRef } from '../workflow/workflowStages';

export type EnquiryFilterMode = 'enquiry-only' | 'line' | 'line-order';

type Props = {
  enquiries: Enquiry[];
  loading?: boolean;
  mode?: EnquiryFilterMode;
  selectedEnquiryId: number;
  selectedItemId: number;
  selectedOrderNo?: string;
  orderOptions?: Array<{ value: string; label: string }>;
  onEnquiryChange: (enquiryId: number) => void;
  onItemChange: (itemId: number) => void;
  onOrderChange?: (orderNo: string) => void;
  onClear?: () => void;
  className?: string;
};

export default function EnquiryLineFilterBar({
  enquiries,
  loading = false,
  mode = 'line',
  selectedEnquiryId,
  selectedItemId,
  selectedOrderNo = '',
  orderOptions = [],
  onEnquiryChange,
  onItemChange,
  onOrderChange,
  onClear,
  className = '',
}: Props) {
  const selectedEnquiry = useMemo(
    () => enquiries.find((e) => Number(e.id) === selectedEnquiryId) ?? null,
    [enquiries, selectedEnquiryId],
  );

  const enquiryOptions = useMemo(
    () =>
      enquiries.map((e) => ({
        value: String(e.id),
        label: `ENQ${10000 + Number(e.id)} · ${e.companyName || e.customerName || 'Customer'}`,
      })),
    [enquiries],
  );

  const itemOptions = useMemo(
    () =>
      (selectedEnquiry?.items ?? []).map((it) => ({
        value: String(it.id),
        label: `${formatEnquiryRef(Number(selectedEnquiryId), it.lineNo)} · ${it.fabric?.fabricName ?? 'Fabric'}`,
      })),
    [selectedEnquiry, selectedEnquiryId],
  );

  if (loading) return <LoadingSpinner />;

  const showSub = mode === 'line' || mode === 'line-order';
  const showOrder = mode === 'line-order';

  return (
    <div className={`wf-filter-bar ${className}`.trim()}>
      <div className="wf-filter-bar__field">
        <label className="form-label">Enquiry ID</label>
        <Select
          value={selectedEnquiryId ? String(selectedEnquiryId) : ''}
          onValueChange={(v) => onEnquiryChange(Number(v) || 0)}
          placeholder={mode === 'enquiry-only' ? 'Select enquiry' : 'All enquiries'}
          options={
            mode === 'enquiry-only'
              ? [{ value: '', label: 'Select enquiry…' }, ...enquiryOptions]
              : [{ value: '', label: 'All enquiries' }, ...enquiryOptions]
          }
        />
      </div>
      {showSub ? (
        <div className="wf-filter-bar__field">
          <label className="form-label">Enquiry sub ID</label>
          <Select
            value={selectedItemId ? String(selectedItemId) : ''}
            onValueChange={(v) => onItemChange(Number(v) || 0)}
            disabled={!selectedEnquiryId}
            placeholder="All sub IDs"
            options={[{ value: '', label: 'All sub IDs' }, ...itemOptions]}
          />
        </div>
      ) : null}
      {showOrder ? (
        <div className="wf-filter-bar__field">
          <label className="form-label">Order ID</label>
          <Select
            value={selectedOrderNo || ''}
            onValueChange={(v) => onOrderChange?.(String(v))}
            disabled={!selectedEnquiryId}
            placeholder="All orders"
            options={[{ value: '', label: 'All orders' }, ...orderOptions]}
          />
        </div>
      ) : null}
      {onClear && (selectedEnquiryId || selectedItemId || selectedOrderNo) ? (
        <button type="button" className="btn btn-secondary btn-sm wf-filter-bar__clear" onClick={onClear}>
          Clear filters
        </button>
      ) : null}
    </div>
  );
}
