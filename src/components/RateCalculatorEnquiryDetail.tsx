import { useEffect, useState } from 'react';
import { ArrowLeft, Building2, Calculator, Clock, FileText, Layers, Palette, User } from 'lucide-react';
import LoadingSpinner from './LoadingSpinner';
import { useToast } from './Toast';
import {
  enquiryService,
  finishRouteService,
  processRouteService,
} from '../services/api';
import type {
  Enquiry,
  FinishRoute,
  ProcessRoute,
  RateCalculatorQueueRow,
} from '../types/types';
import { ENQUIRY_PRIORITY, ENQUIRY_STATUS } from '../types/types';
import EnquiryLineItemsNestedTable from './EnquiryLineItemsNestedTable';

/** Same relations as Enquiry Management — use GET /api/enquiries?filter=… with where (findById + filter was unreliable). */
const ENQUIRY_DETAIL_QUERY = {
  limit: 1,
  include: [
    { relation: 'customerMaster' },
    { relation: 'fabric' },
    { relation: 'lightSource' },
    { relation: 'assignee' },
    {
      relation: 'items',
      scope: {
        include: [
          { relation: 'fabric' },
          { relation: 'color' },
          { relation: 'assignee' },
        ],
      },
    },
  ],
};

function formatDt(dateVal?: string | Date | null): string {
  if (!dateVal) return '—';
  try {
    const d = new Date(dateVal);
    if (Number.isNaN(d.getTime())) return '—';
    return d.toLocaleString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      hour12: true,
    });
  } catch {
    return '—';
  }
}

type Props = {
  enquiryId: number;
  highlightEnquiryItemId: number;
  queueLineHint: RateCalculatorQueueRow | null;
  onBack: () => void;
  onProceedToCalculator: () => void;
};

export default function RateCalculatorEnquiryDetail({
  enquiryId,
  highlightEnquiryItemId,
  queueLineHint,
  onBack,
  onProceedToCalculator,
}: Props) {
  const { addToast } = useToast();
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [loading, setLoading] = useState(true);
  const [routes, setRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    void (async () => {
      try {
        const [rows, pr, fr] = await Promise.all([
          enquiryService.getAll({
            ...ENQUIRY_DETAIL_QUERY,
            where: {id: enquiryId},
          }),
          processRouteService.getAll(),
          finishRouteService.getAll(),
        ]);
        if (!cancelled) {
          const enq = rows[0];
          setEnquiry(enq ?? null);
          setRoutes(pr);
          setFinishRoutes(fr);
          if (!enq) {
            addToast('error', `Enquiry ENQ${10000 + enquiryId} could not be loaded.`);
          }
        }
      } catch (e: unknown) {
        if (!cancelled) {
          setEnquiry(null);
          addToast(
            'error',
            e instanceof Error ? e.message : 'Failed to load enquiry — check API access.',
          );
        }
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enquiryId, addToast]);

  const highlightItem = enquiry?.items?.find((it) => Number(it.id) === Number(highlightEnquiryItemId));

  return (
    <aside
      className="card enquiry-rc-side-panel"
      style={{
        padding: 0,
        overflow: 'hidden',
        borderRadius: 12,
        border: '1px solid #e2e8f0',
        position: 'sticky',
        top: 88,
        maxHeight: 'calc(100vh - 104px)',
        display: 'flex',
        flexDirection: 'column',
        minWidth: 0,
      }}
    >
      <div
        className="form-panel-header enquiry-form-panel__header"
        style={{
          flexShrink: 0,
          borderBottom: '1px solid #e2e8f0',
          padding: '12px 14px',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10, width: '100%' }}>
          <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 8 }}>
            <div style={{ minWidth: 0 }}>
              <h2 style={{ margin: 0, fontSize: 15, fontWeight: 800, color: '#0f172a' }}>Enquiry detail</h2>
              <p style={{ margin: '4px 0 0', fontSize: 11, color: '#64748b', lineHeight: 1.35 }}>
                Same layout as Enquiry Management — review here, then proceed.
              </p>
            </div>
            <button type="button" className="action-btn" aria-label="Close panel" onClick={onBack}>
              <ArrowLeft size={18} />
            </button>
          </div>
          <button
            type="button"
            className="btn btn-primary btn-full"
            style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
            onClick={onProceedToCalculator}
          >
            <Calculator size={16} /> Proceed to Rate Calculator
          </button>
        </div>
      </div>

      {loading ? (
        <div style={{ padding: 32, flex: 1 }}>
          <LoadingSpinner />
        </div>
      ) : !enquiry ? (
        <div style={{ padding: 24, textAlign: 'center', color: '#64748b', fontSize: 13, flex: 1 }}>
          Could not load this enquiry.
        </div>
      ) : (
        <>
          <div style={{ flex: 1, minHeight: 0, overflow: 'auto', overflowX: 'auto', WebkitOverflowScrolling: 'touch' }}>
          <div style={{ padding: '12px 14px', background: '#f8fafc', borderBottom: '1px solid #e2e8f0' }}>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(130px, 1fr))',
                gap: '10px 12px',
                fontSize: 12,
                whiteSpace: 'nowrap',
              }}
            >
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Enquiry ID</div>
                <div style={{ fontWeight: 800, color: '#1e293b' }}>ENQ{10000 + (enquiry.id || 0)}</div>
              </div>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Company</div>
                <div style={{ fontWeight: 600, color: 'var(--color-primary)', display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Building2 size={14} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis' }}>{enquiry.companyName || '—'}</span>
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Priority</div>
                <div>
                  {ENQUIRY_PRIORITY[(enquiry.priority ?? 1) as keyof typeof ENQUIRY_PRIORITY] ?? enquiry.priority}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Status</div>
                <div>{ENQUIRY_STATUS[(enquiry.status ?? 1) as keyof typeof ENQUIRY_STATUS] ?? enquiry.status}</div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Created by</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <User size={14} className="text-slate-400" />
                  {enquiry.createdBy || '—'}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Created at</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} className="text-slate-400" />
                  {formatDt(enquiry.createdAt)}
                </div>
              </div>
              <div>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 4 }}>Updated at</div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <Clock size={14} className="text-slate-400" />
                  {formatDt(enquiry.updatedAt)}
                </div>
              </div>
            </div>

            {(enquiry.remarks || enquiry.reason) && (
              <div style={{ marginTop: 16, paddingTop: 16, borderTop: '1px dashed #e2e8f0' }}>
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8', marginBottom: 8, display: 'flex', alignItems: 'center', gap: 6 }}>
                  <FileText size={12} /> Notes
                </div>
                {enquiry.reason ? (
                  <div style={{ fontSize: 13, color: '#475569', marginBottom: enquiry.remarks ? 8 : 0 }}>
                    <strong style={{ color: '#64748b' }}>Reason:</strong> {enquiry.reason}
                  </div>
                ) : null}
                {enquiry.remarks ? (
                  <div style={{ fontSize: 13, color: '#475569' }}>
                    <strong style={{ color: '#64748b' }}>Remarks:</strong> {enquiry.remarks}
                  </div>
                ) : null}
              </div>
            )}

            {(queueLineHint || highlightItem) && (
              <div
                style={{
                  marginTop: 16,
                  padding: '12px 14px',
                  background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 100%)',
                  border: '1px solid #a7f3d0',
                  borderRadius: 8,
                  fontSize: 13,
                }}
              >
                <div style={{ fontSize: 10, fontWeight: 800, textTransform: 'uppercase', color: '#047857', marginBottom: 8 }}>
                  Line selected for rate calculation
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px 20px', whiteSpace: 'nowrap' }}>
                  <span>
                    <strong>Item:</strong> ENQ{10000 + (enquiry.id || 0)}-{highlightItem?.lineNo ?? queueLineHint?.lineNo ?? '—'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Layers size={12} className="text-slate-500" />
                    <strong>Fabric:</strong> {highlightItem?.fabric?.fabricName ?? queueLineHint?.fabricName ?? '—'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                    <Palette size={12} className="text-slate-500" />
                    <strong>Color:</strong> {highlightItem?.color?.colorName ?? queueLineHint?.colorName ?? '—'}
                  </span>
                  <span>
                    <strong>Qty:</strong>{' '}
                    {highlightItem?.weight != null ? `${highlightItem.weight} kg` : queueLineHint?.quantity != null ? `${queueLineHint.quantity}` : '—'}
                  </span>
                  <span>
                    <strong>Lot:</strong> {highlightItem?.lotStatus ?? queueLineHint?.lotStatus ?? '—'}
                  </span>
                  <span>
                    <strong>Status:</strong>{' '}
                    {highlightItem?.status != null
                      ? ENQUIRY_STATUS[highlightItem.status as keyof typeof ENQUIRY_STATUS] ?? highlightItem.status
                      : queueLineHint?.itemStatus != null
                        ? ENQUIRY_STATUS[queueLineHint.itemStatus as keyof typeof ENQUIRY_STATUS] ?? queueLineHint.itemStatus
                        : '—'}
                  </span>
                </div>
              </div>
            )}
          </div>

          <div className="enquiry-expand-panel enquiry-expand-panel--bounded" style={{ borderRadius: 0, border: 'none', maxHeight: 'none' }}>
            {enquiry.id != null ? (
              <EnquiryLineItemsNestedTable
                enquiryNumericId={enquiry.id}
                items={enquiry.items ?? []}
                processRoutes={routes}
                finishRoutes={finishRoutes}
                mode="readonly"
                highlightItemId={highlightEnquiryItemId}
              />
            ) : null}
          </div>
          </div>

          <div
            style={{
              flexShrink: 0,
              padding: '12px 14px',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'stretch',
              gap: 8,
              background: '#fff',
            }}
          >
            <button type="button" className="btn btn-secondary" style={{ flex: 1 }} onClick={onBack}>
              Close
            </button>
            <button
              type="button"
              className="btn btn-primary"
              style={{ flex: 1, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: 8 }}
              onClick={onProceedToCalculator}
            >
              <Calculator size={16} /> Proceed
            </button>
          </div>
        </>
      )}
    </aside>
  );
}
