import React, { useEffect, useRef, useState } from 'react';
import { useParams, useNavigate, useSearchParams } from 'react-router-dom';
import api, {
  batchRouteProgressService,
  batchService,
  userService,
} from '../services/api';
import { BatchDetailedResponse, BatchRouteProgress, ENQUIRY_STATUS } from '../types/types';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import BatchRouteStageInlinePanel from '../components/BatchRouteStageInlinePanel';
import { useToast } from '../components/Toast';
import {
  Printer,
  FileText,
  ClipboardList,
  Beaker,
  Navigation,
  Clock,
  ChevronRight,
  Scale,
  Factory,
  User,
  Package,
  Building2,
  Activity,
  Award,
  Lock,
  CheckCircle2,
  CircleDashed,
  PartyPopper,
  PlayCircle,
  Sparkles,
  Truck,
} from 'lucide-react';

const DetailItem = ({
  label,
  value,
  highlight = false,
  multiline = false,
}: {
  label: string;
  value: React.ReactNode;
  highlight?: boolean;
  multiline?: boolean;
}) => (
  <div className={`flex flex-col gap-1 min-w-0 ${multiline ? 'py-0.5' : ''}`}>
    <span className="text-[10px] font-semibold text-slate-500 uppercase tracking-wider">{label}</span>
    <span
      className={`text-sm font-semibold leading-snug ${highlight ? 'text-[var(--color-primary)]' : 'text-slate-800'} ${multiline ? 'whitespace-normal break-words' : 'truncate'}`}
    >
      {value ?? '—'}
    </span>
  </div>
);

function parseRouteIds(raw: unknown): number[] {
  if (raw == null) return [];
  if (Array.isArray(raw)) return raw.map((x) => Number(x)).filter((x) => !Number.isNaN(x));
  if (typeof raw === 'string') {
    try {
      const j = JSON.parse(raw);
      return Array.isArray(j) ? j.map((x: unknown) => Number(x)).filter((x: number) => !Number.isNaN(x)) : [];
    } catch {
      return [];
    }
  }
  return [];
}

function findRouteProgress(
  list: BatchRouteProgress[],
  stepSequence: number,
  kind: 'process' | 'finish',
  routeId: number,
): BatchRouteProgress | undefined {
  return list.find((p) => {
    if (p.stepSequence !== stepSequence) return false;
    if (kind === 'process') return p.routeKind === 'process' && Number(p.processRouteId) === Number(routeId);
    return p.routeKind === 'finish' && Number(p.finishRouteId) === Number(routeId);
  });
}

function isRouteStepUnlocked(list: BatchRouteProgress[], stepSequence: number): boolean {
  if (stepSequence <= 0) return true;
  const prev = list.find((p) => p.stepSequence === stepSequence - 1);
  return prev?.status === 'completed';
}

export default function BatchDetails() {
  const { batchId } = useParams<{ batchId: string }>();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();
  const from = searchParams.get('from');
  const returnEnquiryId = searchParams.get('enquiryId');
  const returnItemId = searchParams.get('itemId');
  const { addToast } = useToast();
  const [loading, setLoading] = useState(true);
  const [data, setData] = useState<BatchDetailedResponse | null>(null);
  const [routeProgress, setRouteProgress] = useState<BatchRouteProgress[]>([]);
  const [assignableUsers, setAssignableUsers] = useState<Array<{ id: string | number; username: string }>>([]);
  const [selectedStage, setSelectedStage] = useState<{
    kind: 'Process' | 'Finish';
    routeId: number;
    stepSequence: number;
    routeName: string;
  } | null>(null);

  useEffect(() => {
    if (batchId) void fetchDetails();
  }, [batchId]);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const res = await userService.getAssignable();
        const r = res as { data?: unknown };
        let raw = r?.data ?? res;
        let arr = Array.isArray(raw) ? raw : [];
        if (!cancelled && arr.length === 0) {
          const { data } = await api.get<{ success?: boolean; data?: unknown }>('/api/users');
          const u = data?.data ?? data;
          arr = Array.isArray(u) ? u : [];
        }
        if (!cancelled) setAssignableUsers(arr as Array<{ id: string | number; username: string }>);
      } catch {
        if (!cancelled) setAssignableUsers([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchDetails = async () => {
    try {
      setLoading(true);
      const res = await batchService.getComprehensiveDetails(batchId!);
      setData(res);
      if (res.id != null) {
        try {
          const list = await batchRouteProgressService.list(res.id);
          setRouteProgress(list);
        } catch {
          setRouteProgress([]);
        }
      } else {
        setRouteProgress([]);
      }
    } catch (err) {
      addToast('error', 'Failed to load batch details');
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  // The Delivered transition is now driven server-side by the centralized
  // DeliveryStatusService — completing the final stage flips the batch to
  // "Delivered", marks the enquiry-item as status 11 once every batch is
  // delivered, and rolls up to the enquiry header. The frontend just observes
  // those changes after the post-save fetchDetails refresh and surfaces a
  // celebratory toast for each transition the user is watching.
  const prevBatchDeliveredRef = useRef<boolean | null>(null);
  const prevItemDeliveredRef = useRef<boolean | null>(null);
  useEffect(() => {
    if (!data) return;

    const batchDelivered =
      String(data.status || '').toLowerCase() === 'delivered';
    if (
      prevBatchDeliveredRef.current === false &&
      batchDelivered
    ) {
      addToast(
        'success',
        'All process and finishing stages completed. Batch marked as Delivered.',
      );
    }
    prevBatchDeliveredRef.current = batchDelivered;

    const itemStatus = data.enquiryItem?.status;
    const itemDelivered = Number(itemStatus ?? 0) === 12;
    if (prevItemDeliveredRef.current === false && itemDelivered) {
      addToast(
        'success',
        'All batches completed. Enquiry marked as Delivered.',
      );
    }
    prevItemDeliveredRef.current = itemDelivered;
  }, [data, addToast]);

  if (loading) return <LoadingSpinner />;
  if (!data) {
    return (
      <div className="p-10 text-center text-slate-500 font-semibold uppercase tracking-widest text-sm">
        Batch details not found.
      </div>
    );
  }

  const { enquiry, enquiryItem, quotation, lotDetails, mlrRecipe, machineMaster, productionOrder } = data;
  const processRouteIds = parseRouteIds(enquiryItem?.processRouteIds);
  const finishRouteIds = parseRouteIds(enquiryItem?.finishRouteIds);

  const enquiryRef = `ENQ${10000 + (enquiry?.id || 0)}-${enquiryItem?.lineNo ?? '—'}`;
  const lotStatusLabel = lotDetails?.lotStatus || enquiryItem?.lotStatus || '—';
  const inwardWt =
    lotDetails?.inwardWeight != null
      ? `${lotDetails.inwardWeight} KG`
      : '—';
  const assignee = enquiry?.assignee?.username || '—';

  const breakdownRows = Array.isArray(mlrRecipe?.costBreakdown)
    ? (mlrRecipe!.costBreakdown as Array<Record<string, unknown>>)
    : [];

  const statusLower = String(data.status || '').toLowerCase();
  const isDelivered = statusLower === 'delivered';
  const isCompletedStatus = statusLower === 'completed';
  const statusPillClass = isDelivered
    ? 'erp-status-pill erp-status-pill--delivered'
    : isCompletedStatus
      ? 'bg-emerald-50 text-emerald-800 border-emerald-200'
      : 'bg-sky-50 text-sky-800 border-sky-200';

  const handlePrintJobCard = () => {
    window.requestAnimationFrame(() => {
      window.print();
    });
  };

  const processRouteLine = processRouteIds
    .map((id) => data.processRoutesData?.find((r) => Number(r.routeId) === Number(id))?.routeName)
    .filter(Boolean)
    .join(' → ');
  const finishRouteLine = finishRouteIds
    .map((id) => data.finishRoutesData?.find((r) => Number(r.routeId) === Number(id))?.routeName)
    .filter(Boolean)
    .join(' → ');
  const routesPrintSummary = [
    processRouteLine ? `Process: ${processRouteLine}` : null,
    finishRouteLine ? `Finish: ${finishRouteLine}` : null,
  ]
    .filter(Boolean)
    .join('\n');

  const machineCapacity =
    machineMaster?.minCapacity != null && machineMaster?.maxCapacity != null
      ? `${machineMaster.minCapacity}–${machineMaster.maxCapacity} kg`
      : machineMaster?.minCapacity != null
        ? `min ${machineMaster.minCapacity} kg`
        : machineMaster?.maxCapacity != null
          ? `max ${machineMaster.maxCapacity} kg`
          : null;
  const machineLine = machineMaster
    ? [machineMaster.machineCode, machineMaster.machineName, machineCapacity, machineMaster.fabricType]
        .filter(Boolean)
        .join(' · ')
    : null;

  return (
    <div className="flex flex-col min-h-screen bg-[#eef2f6] font-sans batch-detail-erp">
      <div className="no-print">
        <Header
          breadcrumbs={(() => {
            const crumbs: Array<{ label: string; onClick?: () => void; active?: boolean }> = [];
            if (from === 'delivery') {
              crumbs.push({ label: 'Delivery', onClick: () => navigate('/delivery') });
            } else if (returnEnquiryId && returnItemId) {
              crumbs.push({ label: 'Enquiry', onClick: () => navigate('/enquiry') });
              crumbs.push({
                label: `ENQ${10000 + Number(returnEnquiryId)}-${data?.enquiryItem?.lineNo ?? '—'}`,
                onClick: () =>
                  navigate(`/enquiry/${returnEnquiryId}/items/${returnItemId}?stage=production`),
              });
              crumbs.push({
                label: 'Production',
                onClick: () =>
                  navigate(`/enquiry/${returnEnquiryId}/items/${returnItemId}?stage=production`),
              });
            } else {
              crumbs.push({ label: 'Enquiry', onClick: () => navigate('/enquiry') });
            }
            crumbs.push({ label: data?.batchId ?? 'Batch detail', active: true });
            return crumbs;
          })()}
          showSearch={false}
          actions={
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                className="batch-job-card-print-btn no-print"
                onClick={handlePrintJobCard}
              >
                <Printer size={16} aria-hidden />
                Print job card
              </button>
              <span
                className={
                  isDelivered
                    ? `${statusPillClass} px-3 py-1.5`
                    : `px-3 py-1.5 rounded-full text-[10px] font-bold uppercase tracking-widest border shadow-sm ${statusPillClass}`
                }
              >
                {isDelivered ? <CheckCircle2 size={12} aria-hidden /> : null}
                {data.status}
              </span>
            </div>
          }
        />
      </div>

      <main className="page-content batch-print-root" style={{ maxWidth: '100%', margin: 0 }}>
        <div className="max-w-[1580px] mx-auto w-full flex flex-col gap-7 pb-16 px-4 sm:px-6">
          {/* Printable job card summary */}
          <section className="batch-job-card-sheet" aria-label="Production job card">
            <div className="batch-job-card-sheet__title-row">
              <div>
                <h2 className="batch-job-card-sheet__title">Production job card</h2>
                <p className="batch-job-card-sheet__subtitle">
                  Batch {data.batchId} · {enquiryRef} · A4 print layout
                </p>
              </div>
              <button
                type="button"
                className="batch-job-card-print-btn no-print"
                onClick={handlePrintJobCard}
              >
                <Printer size={16} aria-hidden />
                Print
              </button>
            </div>
            <div className="batch-job-card-sheet__grid">
              <div>
                <div className="batch-job-card-sheet__field-label">Batch number</div>
                <div className="batch-job-card-sheet__field-value">{data.batchId}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Enquiry</div>
                <div className="batch-job-card-sheet__field-value">{enquiryRef}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Company</div>
                <div className="batch-job-card-sheet__field-value">{enquiry?.companyName || '—'}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Batch status</div>
                <div className="batch-job-card-sheet__field-value">{data.status}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Lot status</div>
                <div className="batch-job-card-sheet__field-value">{lotStatusLabel}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Quantity</div>
                <div className="batch-job-card-sheet__field-value">{data.quantity} KG</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Fabric / color</div>
                <div className="batch-job-card-sheet__field-value">
                  {enquiryItem?.fabric?.fabricName || '—'} · {enquiryItem?.color?.colorName || '—'}
                </div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Handled by</div>
                <div className="batch-job-card-sheet__field-value">{assignee}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Inward weight</div>
                <div className="batch-job-card-sheet__field-value">{inwardWt}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Quotation</div>
                <div className="batch-job-card-sheet__field-value">{quotation?.orderNo || '—'}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Production order</div>
                <div className="batch-job-card-sheet__field-value">{productionOrder?.orderNo || '—'}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">PO number</div>
                <div className="batch-job-card-sheet__field-value">{productionOrder?.purchaseOrderNumber || '—'}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Delivery DC</div>
                <div className="batch-job-card-sheet__field-value">{data.deliveryChallanNo || '—'}</div>
              </div>
              <div>
                <div className="batch-job-card-sheet__field-label">Machine</div>
                <div className="batch-job-card-sheet__field-value">{machineLine || '—'}</div>
              </div>
            </div>
            {routesPrintSummary ? (
              <div className="batch-job-card-sheet__routes">
                <span className="batch-job-card-sheet__field-label" style={{ display: 'block', marginBottom: 8 }}>
                  Route sequence
                </span>
                <span style={{ whiteSpace: 'pre-wrap' }}>{routesPrintSummary}</span>
              </div>
            ) : null}
          </section>

          <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4 pt-4 border-b border-slate-100 pb-4 mb-2">
            <div>
              <h2 className="text-xl font-bold text-slate-900 tracking-tight">
                Batch <span style={{ color: 'var(--color-primary)' }}>{data.batchId}</span>
              </h2>
              <p className="text-[11px] font-semibold text-slate-500 uppercase tracking-widest mt-1">
                Production record · enquiry-linked workflow
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-2">
              {/* Compact Lot Info Strip */}
              <div className="flex items-center gap-3 bg-white px-4 py-2 rounded-xl border border-slate-200/60 shadow-sm">
                <div className="flex items-center gap-1.5 border-r border-slate-100 pr-3">
                  <Factory size={14} className="text-slate-400" />
                  <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Lot</span>
                  <span className="text-xs font-bold text-slate-700">{lotStatusLabel}</span>
                </div>
                {lotDetails?.inwardDcNumber && (
                  <div className="flex items-center gap-1.5 border-r border-slate-100 pr-3">
                    <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">DC</span>
                    <span className="text-xs font-bold text-slate-700">{lotDetails.inwardDcNumber}</span>
                  </div>
                )}
                <div className="flex items-center gap-1.5">
                  <Clock size={14} className="text-slate-400" />
                  <span className="text-xs font-bold text-slate-700">
                    {data.createdAt
                      ? new Date(data.createdAt).toLocaleDateString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                        })
                      : '—'}
                  </span>
                </div>
              </div>
            </div>
          </div>



          {/* Production workflow — horizontal roadmap */}
          {(() => {
            type RoadmapStage = {
              key: string;
              kind: 'Process' | 'Finish';
              stepSequence: number;
              routeId: number;
              routeName: string;
              rate: number | string;
              completed: boolean;
              locked: boolean;
              isActiveStep: boolean;
              progress?: BatchRouteProgress;
            };

            const stages: RoadmapStage[] = [];

            processRouteIds.forEach((id, idx) => {
              const route = data.processRoutesData?.find((r) => Number(r.routeId) === Number(id));
              const qRate = quotation?.quotationRouteConfirmedRates?.find(
                (qr) => qr.kind === 'process' && Number(qr.routeId) === Number(id),
              );
              const stepSequence = idx;
              const unlocked = isRouteStepUnlocked(routeProgress, stepSequence);
              const prog = findRouteProgress(routeProgress, stepSequence, 'process', id);
              const completed = prog?.status === 'completed';
              stages.push({
                key: `p-${id}-${stepSequence}`,
                kind: 'Process',
                stepSequence,
                routeId: id,
                routeName: route?.routeName || `Route ${id}`,
                rate: qRate?.confirmedRate ?? route?.rate ?? 0,
                completed,
                locked: !unlocked,
                isActiveStep: unlocked && !completed,
                progress: prog,
              });
            });

            finishRouteIds.forEach((id, idx) => {
              const route = data.finishRoutesData?.find((r) => Number(r.routeId) === Number(id));
              const qRate = quotation?.quotationRouteConfirmedRates?.find(
                (qr) => qr.kind === 'finish' && Number(qr.routeId) === Number(id),
              );
              const stepSequence = processRouteIds.length + idx;
              const unlocked = isRouteStepUnlocked(routeProgress, stepSequence);
              const prog = findRouteProgress(routeProgress, stepSequence, 'finish', id);
              const completed = prog?.status === 'completed';
              stages.push({
                key: `f-${id}-${stepSequence}`,
                kind: 'Finish',
                stepSequence,
                routeId: id,
                routeName: route?.routeName || `Route ${id}`,
                rate: qRate?.confirmedRate ?? route?.rate ?? 0,
                completed,
                locked: !unlocked,
                isActiveStep: unlocked && !completed,
                progress: prog,
              });
            });

            const completedCount = stages.filter((s) => s.completed).length;
            const totalCount = stages.length;
            const percent = totalCount === 0 ? 0 : Math.round((completedCount / totalCount) * 100);

            const selected = selectedStage
              ? stages.find(
                  (s) =>
                    s.kind === selectedStage.kind &&
                    s.stepSequence === selectedStage.stepSequence &&
                    Number(s.routeId) === Number(selectedStage.routeId),
                )
              : undefined;

            // Auto-fill weight for the selected stage:
            //   • first stage  → batch weight (data.quantity)
            //   • later stages → previous stage's saved out-weight
            let autoFillWeight: number | string | null = null;
            let autoFillSource: 'batch' | 'previous' | null = null;
            let autoFillSourceLabel: string | null = null;
            if (selected) {
              if (selected.stepSequence === 0) {
                if (data.quantity != null && String(data.quantity) !== '') {
                  autoFillWeight = data.quantity;
                  autoFillSource = 'batch';
                  autoFillSourceLabel = `${Number(data.quantity).toLocaleString('en-IN')} kg`;
                }
              } else {
                const prev = stages.find((s) => s.stepSequence === selected.stepSequence - 1);
                const prevOut = prev?.progress?.outWeight;
                if (prevOut != null && String(prevOut) !== '') {
                  autoFillWeight = prevOut;
                  autoFillSource = 'previous';
                  autoFillSourceLabel = prev?.routeName
                    ? `${prev.routeName} → ${Number(prevOut).toLocaleString('en-IN')} kg`
                    : `${Number(prevOut).toLocaleString('en-IN')} kg`;
                }
              }
            }

            const formatStageTime = (iso?: string) => {
              if (!iso) return null;
              const d = new Date(iso);
              if (Number.isNaN(d.getTime())) return null;
              return d.toLocaleString('en-IN', {
                day: '2-digit',
                month: 'short',
                hour: '2-digit',
                minute: '2-digit',
              });
            };

            return (
              <section className="erp-roadmap-section erp-route-workflow no-print-internal">
                <header className="erp-roadmap-section__head">
                  <div className="erp-roadmap-section__title-block">
                    <div className="erp-roadmap-section__icon">
                      <Navigation size={18} aria-hidden />
                    </div>
                    <div>
                      <h3 className="erp-roadmap-section__title">Production workflow</h3>
                      <p className="erp-roadmap-section__subtitle">
                        Sequential routes — open the active step to capture production data, or review any
                        completed stage.
                      </p>
                    </div>
                  </div>
                  {totalCount > 0 ? (
                    <div className="erp-roadmap-section__progress" aria-label="Workflow progress">
                      <div className="erp-roadmap-section__progress-meta">
                        <span className="erp-roadmap-section__progress-label">Progress</span>
                        <span className="erp-roadmap-section__progress-value">
                          {completedCount} / {totalCount} · {percent}%
                        </span>
                      </div>
                      <div className="erp-roadmap-section__progress-bar" role="presentation">
                        <span
                          className="erp-roadmap-section__progress-fill"
                          style={{ width: `${percent}%` }}
                        />
                      </div>
                    </div>
                  ) : null}
                </header>

                {totalCount === 0 ? (
                  <div className="erp-roadmap-section__empty">
                    No routes configured on this enquiry line.
                  </div>
                ) : (
                  <div className="erp-roadmap-scroll" role="list" aria-label="Production stages">
                    <ol className="erp-roadmap-track">
                      {stages.map((stage, idx) => {
                        const isSelected =
                          selected != null &&
                          selected.kind === stage.kind &&
                          selected.stepSequence === stage.stepSequence &&
                          Number(selected.routeId) === Number(stage.routeId);

                        const statusLabel = stage.completed
                          ? 'Completed'
                          : stage.locked
                            ? 'Pending'
                            : stage.progress?.status === 'in_progress'
                              ? 'In progress'
                              : 'Active';

                        const statusModifier = stage.completed
                          ? 'completed'
                          : stage.locked
                            ? 'pending'
                            : 'active';

                        const completedAt = formatStageTime(stage.progress?.processEndTime);
                        const startedAt = formatStageTime(stage.progress?.processStartTime);
                        const timingLine = stage.completed
                          ? completedAt
                            ? `Completed ${completedAt}`
                            : 'Completed'
                          : stage.progress?.status === 'in_progress'
                            ? startedAt
                              ? `Started ${startedAt}`
                              : 'In progress'
                            : stage.locked
                              ? 'Awaiting previous step'
                              : 'Ready to start';

                        return (
                          <li
                            key={stage.key}
                            className="erp-roadmap-step"
                            role="listitem"
                            style={{ animationDelay: `${idx * 60}ms` }}
                          >
                            <button
                              type="button"
                              className={`erp-stage-card erp-stage-card--${statusModifier} ${isSelected ? 'erp-stage-card--selected' : ''}`}
                              onClick={() =>
                                setSelectedStage(
                                  isSelected
                                    ? null
                                    : {
                                        kind: stage.kind,
                                        routeId: stage.routeId,
                                        stepSequence: stage.stepSequence,
                                        routeName: stage.routeName,
                                      },
                                )
                              }
                              aria-expanded={isSelected}
                            >
                              <div className="erp-stage-card__top">
                                <span
                                  className={`erp-stage-card__index erp-stage-card__index--${stage.kind.toLowerCase()}`}
                                >
                                  {stage.kind === 'Process' ? 'P' : 'F'}
                                  {stage.stepSequence + 1}
                                </span>
                                <span
                                  className={`erp-stage-card__status erp-stage-card__status--${statusModifier}`}
                                >
                                  {stage.completed ? (
                                    <CheckCircle2 size={11} aria-hidden />
                                  ) : stage.locked ? (
                                    <Lock size={11} aria-hidden />
                                  ) : (
                                    <PlayCircle size={11} aria-hidden />
                                  )}
                                  {statusLabel}
                                </span>
                              </div>
                              <div className="erp-stage-card__name" title={stage.routeName}>
                                {stage.routeName}
                              </div>
                              <div className="erp-stage-card__meta">
                                <span className="erp-stage-card__rate">
                                  ₹{Number(stage.rate || 0).toLocaleString('en-IN')}
                                </span>
                                <span className="erp-stage-card__divider" aria-hidden />
                                <span className="erp-stage-card__timing">{timingLine}</span>
                              </div>
                              <div
                                className={`erp-stage-card__indicator erp-stage-card__indicator--${statusModifier}`}
                                aria-hidden
                              >
                                {stage.completed ? (
                                  <CheckCircle2 size={14} aria-hidden />
                                ) : stage.locked ? (
                                  <CircleDashed size={14} aria-hidden />
                                ) : (
                                  <PlayCircle size={14} aria-hidden />
                                )}
                              </div>
                            </button>
                            {idx < stages.length - 1 ? (
                              <div
                                className={`erp-roadmap-connector ${stage.completed ? 'erp-roadmap-connector--done' : ''}`}
                                aria-hidden
                              >
                                <span className="erp-roadmap-connector__line" />
                                <ChevronRight
                                  size={18}
                                  strokeWidth={2.5}
                                  className="erp-roadmap-connector__chevron"
                                />
                              </div>
                            ) : (
                              <div
                                className={`erp-roadmap-connector erp-roadmap-connector--end ${completedCount === totalCount ? 'erp-roadmap-connector--done' : ''}`}
                                aria-hidden
                              >
                                <span className="erp-roadmap-connector__line" />
                                <ChevronRight
                                  size={18}
                                  strokeWidth={2.5}
                                  className="erp-roadmap-connector__chevron"
                                />
                              </div>
                            )}
                          </li>
                        );
                      })}
                      {totalCount > 0 ? (
                        <li
                          className="erp-roadmap-end"
                          role="listitem"
                          aria-label={
                            completedCount === totalCount && isDelivered
                              ? 'Batch delivered'
                              : 'Final delivery checkpoint'
                          }
                        >
                          <div
                            className={`erp-roadmap-end-card ${completedCount === totalCount ? 'erp-roadmap-end-card--ready' : ''} ${isDelivered ? 'erp-roadmap-end-card--delivered' : ''}`}
                          >
                            <div className="erp-roadmap-end-card__icon" aria-hidden>
                              {isDelivered ? (
                                <Truck size={18} />
                              ) : completedCount === totalCount ? (
                                <Sparkles size={18} />
                              ) : (
                                <Award size={18} />
                              )}
                            </div>
                            <div className="erp-roadmap-end-card__label">
                              {isDelivered
                                ? 'Delivered'
                                : completedCount === totalCount
                                  ? 'Production complete'
                                  : 'Delivery'}
                            </div>
                            <div className="erp-roadmap-end-card__hint">
                              {isDelivered
                                ? 'Batch handed off'
                                : completedCount === totalCount
                                  ? 'Marking as delivered…'
                                  : `${completedCount} / ${totalCount} stages`}
                            </div>
                          </div>
                        </li>
                      ) : null}
                    </ol>
                  </div>
                )}

                <div
                  className={`erp-stage-inline-wrap ${selected ? 'erp-stage-inline-wrap--open' : ''}`}
                  aria-hidden={!selected}
                >
                  {selected && data.id != null ? (
                    <BatchRouteStageInlinePanel
                      key={`${selected.kind}-${selected.stepSequence}-${selected.routeId}`}
                      batchInternalId={data.id}
                      enquiryId={enquiry?.id ?? 0}
                      enquiryItemId={enquiryItem?.id ?? data.enquiryItemId}
                      quotationOrderId={quotation?.id}
                      enquiryItemSavedMlrId={mlrRecipe?.id}
                      stepSequence={selected.stepSequence}
                      routeKindUi={selected.kind}
                      routeId={selected.routeId}
                      routeName={selected.routeName}
                      locked={selected.locked}
                      existing={selected.progress}
                      assignableUsers={assignableUsers}
                      autoFillWeight={autoFillWeight}
                      autoFillSource={autoFillSource}
                      autoFillSourceLabel={autoFillSourceLabel}
                      onClose={() => setSelectedStage(null)}
                      onAfterSave={async () => {
                        if (data.id == null) return;
                        try {
                          // Refresh both the route progress AND the
                          // batch/enquiry context so the centralized
                          // delivery cascade (batch.status / enquiryItem.status)
                          // is reflected without a page reload.
                          const [list, refreshed] = await Promise.all([
                            batchRouteProgressService.list(data.id),
                            batchService.getComprehensiveDetails(batchId!),
                          ]);
                          setRouteProgress(list);
                          setData(refreshed);
                        } catch {
                          /* ignore */
                        }
                      }}
                      onToast={(type, message) => addToast(type, message)}
                    />
                  ) : null}
                </div>

                {isDelivered && totalCount > 0 ? (
                  (() => {
                    const lastCompletion = stages
                      .map((s) => s.progress?.processEndTime)
                      .filter((x): x is string => Boolean(x))
                      .sort()
                      .pop();
                    const finalOutWeight = (() => {
                      for (let i = stages.length - 1; i >= 0; i--) {
                        const w = stages[i].progress?.outWeight;
                        if (w != null) return w;
                      }
                      return null;
                    })();
                    const completedAtIso = lastCompletion || data.updatedAt;
                    const completedAtLabel = completedAtIso
                      ? new Date(completedAtIso).toLocaleString('en-IN', {
                          day: '2-digit',
                          month: 'short',
                          year: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : '—';
                    return (
                      <div
                        className="erp-delivery-summary"
                        role="status"
                        aria-live="polite"
                      >
                        <div className="erp-delivery-summary__halo" aria-hidden />
                        <div className="erp-delivery-summary__head">
                          <span className="erp-delivery-summary__icon" aria-hidden>
                            <PartyPopper size={20} />
                          </span>
                          <div>
                            <div className="erp-delivery-summary__eyebrow">
                              Production complete · Delivered
                            </div>
                            <h4 className="erp-delivery-summary__title">
                              Batch successfully delivered
                            </h4>
                            <p className="erp-delivery-summary__sub">
                              All process and finishing stages were completed and the batch was
                              automatically marked as Delivered.
                            </p>
                          </div>
                        </div>
                        <dl className="erp-delivery-summary__grid">
                          <div className="erp-delivery-summary__cell">
                            <dt>Completed at</dt>
                            <dd>{completedAtLabel}</dd>
                          </div>
                          <div className="erp-delivery-summary__cell">
                            <dt>Stages completed</dt>
                            <dd>
                              {completedCount} <span className="erp-delivery-summary__faded">of {totalCount}</span>
                            </dd>
                          </div>
                          <div className="erp-delivery-summary__cell">
                            <dt>Final output weight</dt>
                            <dd>
                              {finalOutWeight != null
                                ? `${Number(finalOutWeight).toLocaleString('en-IN')} kg`
                                : '—'}
                            </dd>
                          </div>
                        </dl>
                      </div>
                    );
                  })()
                ) : null}
              </section>
            );
          })()}
        </div>
      </main>
    </div>
  );
}
