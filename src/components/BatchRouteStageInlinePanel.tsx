import React, { useEffect, useMemo, useState } from 'react';
import axios from 'axios';
import {
  CheckCircle2,
  Link2,
  Loader2,
  Lock,
  Pencil,
  Plus,
  Save,
  X,
} from 'lucide-react';
import { batchRouteProgressService } from '../services/api';
import type { BatchRouteProgress } from '../types/types';

function isoToDatetimeLocal(iso?: string): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

function normalizeRouteLabel(name: string): string {
  return String(name || '')
    .trim()
    .toLowerCase();
}

function boolToSelect(v: boolean | undefined): string {
  if (v === true) return 'yes';
  if (v === false) return 'no';
  return '';
}

function selectToBool(v: string): boolean | undefined {
  if (v === 'yes') return true;
  if (v === 'no') return false;
  return undefined;
}

function axiosMessage(e: unknown): string {
  if (axios.isAxiosError(e)) {
    const d = e.response?.data as { error?: { message?: string }; message?: string } | undefined;
    return d?.error?.message ?? d?.message ?? e.message ?? 'Request failed';
  }
  return 'Request failed';
}

function formatTime(iso?: string | null): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

function calculateDuration(start?: string | null, end?: string | null): string {
  if (!start || !end) return '—';
  const t0 = new Date(start).getTime();
  const t1 = new Date(end).getTime();
  if (Number.isNaN(t0) || Number.isNaN(t1) || t1 <= t0) return '—';

  const diffMs = t1 - t0;
  const totalMinutes = Math.floor(diffMs / (1000 * 60));
  const totalHours = Math.floor(totalMinutes / 60);
  const minutes = totalMinutes % 60;

  const days = Math.floor(totalHours / 24);
  const hours = totalHours % 24;

  const parts: string[] = [];
  if (days > 0) parts.push(`${days}d`);
  if (hours > 0) parts.push(`${hours}h`);
  if (minutes > 0) parts.push(`${minutes}m`);

  return parts.length > 0 ? parts.join(' ') : '0m';
}

export type BatchRouteStageInlinePanelProps = {
  batchInternalId: number;
  enquiryId: number;
  enquiryItemId: number;
  quotationOrderId?: number;
  enquiryItemSavedMlrId?: number;
  stepSequence: number;
  routeKindUi: 'Process' | 'Finish';
  routeId: number;
  routeName: string;
  /** Locked stage cannot be edited — only viewed. */
  locked: boolean;
  existing?: BatchRouteProgress;
  assignableUsers: Array<{ id: string | number; username: string }>;
  /** Suggested weight to auto-fill when no value has been saved yet. */
  autoFillWeight?: number | string | null;
  /** Where the auto-fill value came from — drives the helper text label. */
  autoFillSource?: 'batch' | 'previous' | null;
  /** Optional human-readable label for the auto-fill source (e.g. previous stage name). */
  autoFillSourceLabel?: string | null;
  onClose: () => void;
  onAfterSave: () => Promise<void> | void;
  onToast: (type: 'success' | 'error', message: string) => void;
};

type RowMode = 'view' | 'edit' | 'create';

export default function BatchRouteStageInlinePanel({
  batchInternalId,
  enquiryId,
  enquiryItemId,
  quotationOrderId,
  enquiryItemSavedMlrId,
  stepSequence,
  routeKindUi,
  routeId,
  routeName,
  locked,
  existing,
  assignableUsers,
  autoFillWeight,
  autoFillSource,
  autoFillSourceLabel,
  onClose,
  onAfterSave,
  onToast,
}: BatchRouteStageInlinePanelProps) {
  const completed = existing?.status === 'completed';
  const routeKindApi = routeKindUi === 'Finish' ? 'finish' : 'process';

  const isDyeing = normalizeRouteLabel(routeName) === normalizeRouteLabel('Dyeing');
  const isCompacting = normalizeRouteLabel(routeName) === normalizeRouteLabel('Compacting');

  const autoFillWeightStr =
    autoFillWeight != null && String(autoFillWeight).trim() !== '' ? String(autoFillWeight) : '';

  const [mode, setMode] = useState<RowMode>('view');

  const [inWeight, setInWeight] = useState('');
  const [outWeight, setOutWeight] = useState('');
  const [startLocal, setStartLocal] = useState('');
  const [endLocal, setEndLocal] = useState('');
  const [attendedBy, setAttendedBy] = useState('');
  const [mrsMatch, setMrsMatch] = useState('');
  const [additionalDyes, setAdditionalDyes] = useState('');
  const [ghsAchievable, setGhsAchievable] = useState('');

  const [formError, setFormError] = useState('');
  const [savingAction, setSavingAction] = useState<null | 'save' | 'complete'>(null);
  const [weightAutoFilled, setWeightAutoFilled] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const enterCreateMode = () => {
    setFormError('');
    if (autoFillWeightStr) {
      setInWeight(autoFillWeightStr);
      setWeightAutoFilled(true);
    } else {
      setInWeight('');
      setWeightAutoFilled(false);
    }
    setOutWeight('');
    setStartLocal('');
    setEndLocal('');
    setAttendedBy('');
    setMrsMatch('');
    setAdditionalDyes('');
    setGhsAchievable('');
    setMode('create');
  };

  const enterEditMode = () => {
    setFormError('');
    if (existing?.inWeight != null) {
      setInWeight(String(existing.inWeight));
      setWeightAutoFilled(false);
    } else if (autoFillWeightStr) {
      setInWeight(autoFillWeightStr);
      setWeightAutoFilled(true);
    } else {
      setInWeight('');
      setWeightAutoFilled(false);
    }
    setOutWeight(existing?.outWeight != null ? String(existing.outWeight) : '');
    setStartLocal(isoToDatetimeLocal(existing?.processStartTime));
    setEndLocal(isoToDatetimeLocal(existing?.processEndTime));
    setAttendedBy(existing?.attendedByUserId != null ? String(existing.attendedByUserId) : '');
    setMrsMatch(boolToSelect(existing?.mrsMatch));
    setAdditionalDyes(boolToSelect(existing?.additionalDyesColor));
    setGhsAchievable(boolToSelect(existing?.ghsAchievable));
    setMode('edit');
  };

  // Whenever the underlying stage identity changes, reset the panel back to view.
  useEffect(() => {
    setMode('view');
    setFormError('');
  }, [stepSequence, routeId, routeKindUi]);

  const handleInWeightChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    setInWeight(e.target.value);
    setWeightAutoFilled(false);
  };

  const validateComplete = useMemo(() => {
    return (): string | null => {
      const wIn = Number(inWeight);
      const wOut = Number(outWeight);
      if (!inWeight.trim() || !outWeight.trim()) return 'Weight and out weight are required.';
      if (!Number.isFinite(wIn) || !Number.isFinite(wOut) || wIn <= 0 || wOut <= 0) {
        return 'Weights must be valid numbers greater than zero.';
      }
      if (!startLocal.trim() || !endLocal.trim()) return 'Start and end times are required.';
      const t0 = new Date(startLocal).getTime();
      const t1 = new Date(endLocal).getTime();
      if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) {
        return 'End time must be after start time.';
      }
      if (!attendedBy.trim()) return 'Attended by is required.';
      if (isDyeing) {
        if (!mrsMatch || !additionalDyes) return 'MRS match and additional dyes color are required for dyeing.';
      }
      if (isCompacting) {
        if (!ghsAchievable) return 'GHS achievable is required for compacting.';
      }
      return null;
    };
  }, [inWeight, outWeight, startLocal, endLocal, attendedBy, mrsMatch, additionalDyes, ghsAchievable, isDyeing, isCompacting]);

  const buildPayload = (action: 'save' | 'complete') => ({
    action,
    routeKind: routeKindApi as 'process' | 'finish',
    routeId,
    stepSequence,
    enquiryId,
    enquiryItemId,
    quotationOrderId,
    enquiryItemSavedMlrId,
    inWeight: inWeight.trim() === '' ? undefined : inWeight,
    outWeight: outWeight.trim() === '' ? undefined : outWeight,
    processStartTime: startLocal.trim() === '' ? undefined : new Date(startLocal).toISOString(),
    processEndTime: endLocal.trim() === '' ? undefined : new Date(endLocal).toISOString(),
    attendedByUserId: attendedBy.trim() === '' ? undefined : Number(attendedBy),
    mrsMatch: selectToBool(mrsMatch),
    additionalDyesColor: selectToBool(additionalDyes),
    ghsAchievable: selectToBool(ghsAchievable),
  });

  const flashJustSaved = () => {
    setJustSaved(true);
    window.setTimeout(() => setJustSaved(false), 1600);
  };

  const handleSave = async () => {
    setFormError('');
    setSavingAction('save');
    try {
      await batchRouteProgressService.upsert(batchInternalId, buildPayload('save'));
      onToast('success', 'Production entry saved');
      flashJustSaved();
      setMode('view');
      await onAfterSave();
    } catch (e: unknown) {
      onToast('error', axiosMessage(e));
    } finally {
      setSavingAction(null);
    }
  };

  const handleComplete = async () => {
    const err = validateComplete();
    if (err) {
      setFormError(err);
      return;
    }
    setFormError('');
    setSavingAction('complete');
    try {
      await batchRouteProgressService.upsert(batchInternalId, buildPayload('complete'));
      onToast('success', 'Stage completed');
      flashJustSaved();
      setMode('view');
      await onAfterSave();
    } catch (e: unknown) {
      const msg = axiosMessage(e);
      setFormError(msg);
      onToast('error', msg);
    } finally {
      setSavingAction(null);
    }
  };

  const handleCompleteFromView = async () => {
    if (!existing) return;
    // Pre-populate from existing so validation runs on the saved snapshot.
    enterEditMode();
    // Then immediately invoke complete (state updates asynchronously, so we
    // build the payload from existing values directly).
    setFormError('');
    setSavingAction('complete');
    try {
      const inW = existing.inWeight != null ? String(existing.inWeight) : '';
      const outW = existing.outWeight != null ? String(existing.outWeight) : '';
      const sLocal = isoToDatetimeLocal(existing.processStartTime);
      const eLocal = isoToDatetimeLocal(existing.processEndTime);
      const att = existing.attendedByUserId != null ? String(existing.attendedByUserId) : '';
      const mrs = boolToSelect(existing.mrsMatch);
      const addD = boolToSelect(existing.additionalDyesColor);
      const ghs = boolToSelect(existing.ghsAchievable);

      const wIn = Number(inW);
      const wOut = Number(outW);
      if (!inW.trim() || !outW.trim() || !Number.isFinite(wIn) || !Number.isFinite(wOut) || wIn <= 0 || wOut <= 0) {
        setFormError('Weights must be valid numbers greater than zero.');
        setSavingAction(null);
        return;
      }
      if (!sLocal.trim() || !eLocal.trim()) {
        setFormError('Start and end times are required.');
        setSavingAction(null);
        return;
      }
      const t0 = new Date(sLocal).getTime();
      const t1 = new Date(eLocal).getTime();
      if (!Number.isFinite(t0) || !Number.isFinite(t1) || t1 <= t0) {
        setFormError('End time must be after start time.');
        setSavingAction(null);
        return;
      }
      if (!att.trim()) {
        setFormError('Attended by is required.');
        setSavingAction(null);
        return;
      }
      if (isDyeing && (!mrs || !addD)) {
        setFormError('MRS match and additional dyes color are required for dyeing.');
        setSavingAction(null);
        return;
      }
      if (isCompacting && !ghs) {
        setFormError('GHS achievable is required for compacting.');
        setSavingAction(null);
        return;
      }

      await batchRouteProgressService.upsert(batchInternalId, {
        action: 'complete',
        routeKind: routeKindApi as 'process' | 'finish',
        routeId,
        stepSequence,
        enquiryId,
        enquiryItemId,
        quotationOrderId,
        enquiryItemSavedMlrId,
        inWeight: inW,
        outWeight: outW,
        processStartTime: new Date(sLocal).toISOString(),
        processEndTime: new Date(eLocal).toISOString(),
        attendedByUserId: Number(att),
        mrsMatch: selectToBool(mrs),
        additionalDyesColor: selectToBool(addD),
        ghsAchievable: selectToBool(ghs),
      });
      onToast('success', 'Stage completed');
      flashJustSaved();
      setMode('view');
      await onAfterSave();
    } catch (e: unknown) {
      const msg = axiosMessage(e);
      setFormError(msg);
      onToast('error', msg);
    } finally {
      setSavingAction(null);
    }
  };

  const handleCancel = () => {
    setFormError('');
    setMode('view');
  };

  // Header pill state mirrors the underlying stage status so the badge stays
  // consistent regardless of which row mode we're in.
  const headerStatusLabel = completed
    ? 'Completed'
    : locked
      ? 'Locked'
      : existing?.status === 'in_progress'
        ? 'In progress'
        : 'Active';

  const headerStatusModifier = completed ? 'completed' : locked ? 'pending' : 'active';

  // Whether the table currently renders any row (saved or being created).
  const hasRow = existing != null || mode === 'create';

  // Whether the user can add a brand-new entry. Only meaningful when no record
  // is present yet AND the stage is unlocked AND we're not already creating.
  const canAdd = !existing && !locked && mode !== 'create';

  // Whether to show row-level edit/complete actions on the saved record.
  const canEditExisting = existing != null && !completed && !locked;

  const editing = mode === 'edit' || mode === 'create';

  const autoFillHintText = autoFillSource === 'batch'
    ? `Auto-filled from batch weight${autoFillSourceLabel ? ` · ${autoFillSourceLabel}` : ''}`
    : autoFillSource === 'previous'
      ? `Auto-filled from previous stage${autoFillSourceLabel ? ` · ${autoFillSourceLabel}` : ''}`
      : 'Auto-filled';

  const colCount = 8 + (isDyeing ? 2 : 0) + (isCompacting ? 1 : 0);

  return (
    <div
      className="erp-stage-inline-panel"
      role="region"
      aria-label={`${routeKindUi} step ${stepSequence + 1} — ${routeName}`}
    >
      <header className="erp-stage-inline-panel__head erp-stage-inline-panel__head--compact">
        <div className="erp-stage-inline-panel__head-left">
          <div className="erp-stage-inline-panel__eyebrow">
            <span
              className={`erp-stage-inline-panel__kind erp-stage-inline-panel__kind--${routeKindUi.toLowerCase()}`}
            >
              {routeKindUi} · Step {stepSequence + 1}
            </span>
            <span
              className={`erp-stage-inline-panel__status-pill erp-stage-inline-panel__status-pill--${headerStatusModifier}`}
            >
              {completed ? (
                <CheckCircle2 size={12} aria-hidden />
              ) : locked ? (
                <Lock size={12} aria-hidden />
              ) : null}
              {headerStatusLabel}
            </span>
          </div>
          <h3 className="erp-stage-inline-panel__title">{routeName}</h3>
        </div>
        <button
          type="button"
          className="erp-stage-inline-panel__close"
          onClick={onClose}
          aria-label="Collapse stage panel"
        >
          <X size={18} aria-hidden />
        </button>
      </header>

      <div className="erp-stage-table-wrap">
        <div className="erp-stage-table-toolbar">
          <div className="erp-stage-table-toolbar__title">
            <span className="erp-stage-table-toolbar__title-text">Production entries</span>
            <span className="erp-stage-table-toolbar__sub">
              {existing ? '1 entry · captured' : 'No entries yet'}
            </span>
          </div>
          {canAdd ? (
            <button
              type="button"
              className="erp-stage-add-btn"
              onClick={enterCreateMode}
            >
              <Plus size={14} aria-hidden />
              Add entry
            </button>
          ) : null}
        </div>

        <div className="erp-stage-table-scroll">
          <table className="erp-stage-table">
            <thead>
              <tr>
                <th className="erp-stage-table__th">Weight (kg)</th>
                <th className="erp-stage-table__th">Out weight (kg)</th>
                <th className="erp-stage-table__th">Start time</th>
                <th className="erp-stage-table__th">End time</th>
                <th className="erp-stage-table__th">Duration</th>
                <th className="erp-stage-table__th">Attended by</th>
                {isDyeing ? (
                  <>
                    <th className="erp-stage-table__th">MRS match</th>
                    <th className="erp-stage-table__th">Add. dyes</th>
                  </>
                ) : null}
                {isCompacting ? <th className="erp-stage-table__th">GHS</th> : null}
                <th className="erp-stage-table__th">Status</th>
                <th className="erp-stage-table__th erp-stage-table__th--actions">Actions</th>
              </tr>
            </thead>
            <tbody>
              {!hasRow ? (
                <tr>
                  <td className="erp-stage-table__empty" colSpan={colCount}>
                    {locked
                      ? 'Stage locked — complete the previous stage to enable production capture.'
                      : 'No production entry captured yet. Click “Add entry” to begin.'}
                  </td>
                </tr>
              ) : null}

              {hasRow && !editing && existing ? (
                <tr
                  className={`erp-stage-row erp-stage-row--view ${justSaved ? 'erp-stage-row--just-saved' : ''} ${completed ? 'erp-stage-row--completed' : ''}`}
                >
                  <td className="erp-stage-table__td">
                    <span className="erp-stage-row__num">
                      {existing.inWeight != null ? Number(existing.inWeight).toLocaleString('en-IN') : '—'}
                    </span>
                  </td>
                  <td className="erp-stage-table__td">
                    <span className="erp-stage-row__num">
                      {existing.outWeight != null ? Number(existing.outWeight).toLocaleString('en-IN') : '—'}
                    </span>
                  </td>
                  <td className="erp-stage-table__td erp-stage-row__time">
                    {formatTime(existing.processStartTime)}
                  </td>
                  <td className="erp-stage-table__td erp-stage-row__time">
                    {formatTime(existing.processEndTime)}
                  </td>
                  <td className="erp-stage-table__td erp-stage-row__duration">
                    {calculateDuration(existing.processStartTime, existing.processEndTime)}
                  </td>
                  <td className="erp-stage-table__td">
                    {existing.attendedByUsername || '—'}
                  </td>
                  {isDyeing ? (
                    <>
                      <td className="erp-stage-table__td">{boolDisplay(existing.mrsMatch)}</td>
                      <td className="erp-stage-table__td">{boolDisplay(existing.additionalDyesColor)}</td>
                    </>
                  ) : null}
                  {isCompacting ? (
                    <td className="erp-stage-table__td">{boolDisplay(existing.ghsAchievable)}</td>
                  ) : null}
                  <td className="erp-stage-table__td">
                    <span
                      className={`erp-stage-row__status erp-stage-row__status--${completed ? 'completed' : 'in-progress'}`}
                    >
                      {completed ? <CheckCircle2 size={11} aria-hidden /> : null}
                      {completed ? 'Completed' : 'In progress'}
                    </span>
                  </td>
                  <td className="erp-stage-table__td erp-stage-table__td--actions">
                    {canEditExisting ? (
                      <div className="erp-stage-row__actions">
                        <button
                          type="button"
                          className="erp-stage-row__icon-btn"
                          onClick={enterEditMode}
                          aria-label="Edit entry"
                          title="Edit"
                        >
                          <Pencil size={14} aria-hidden />
                        </button>
                        <button
                          type="button"
                          className="erp-stage-row__icon-btn erp-stage-row__icon-btn--complete"
                          onClick={() => void handleCompleteFromView()}
                          aria-label="Complete stage"
                          title="Complete stage"
                          disabled={savingAction !== null}
                        >
                          {savingAction === 'complete' ? (
                            <Loader2 size={14} className="erp-stage-row__spin" aria-hidden />
                          ) : (
                            <CheckCircle2 size={14} aria-hidden />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="erp-stage-row__locked-tag">
                        {completed ? (
                          <>
                            <CheckCircle2 size={11} aria-hidden /> Locked
                          </>
                        ) : (
                          <>
                            <Lock size={11} aria-hidden /> Locked
                          </>
                        )}
                      </span>
                    )}
                  </td>
                </tr>
              ) : null}

              {editing ? (
                <tr className={`erp-stage-row erp-stage-row--edit ${mode === 'create' ? 'erp-stage-row--create' : ''}`}>
                  <td className="erp-stage-table__td">
                    <div className="erp-stage-row__cell">
                      <input
                        type="number"
                        step="any"
                        min={0}
                        className={`erp-stage-row__input ${weightAutoFilled ? 'erp-stage-row__input--autofill' : ''}`}
                        value={inWeight}
                        onChange={handleInWeightChange}
                        placeholder="Weight"
                      />
                      {weightAutoFilled ? (
                        <span
                          className="erp-stage-row__cell-icon"
                          aria-hidden
                          title={autoFillHintText}
                        >
                          <Link2 size={11} />
                        </span>
                      ) : null}
                    </div>
                  </td>
                  <td className="erp-stage-table__td">
                    <input
                      type="number"
                      step="any"
                      min={0}
                      className="erp-stage-row__input"
                      value={outWeight}
                      onChange={(e) => setOutWeight(e.target.value)}
                      placeholder="Out weight"
                    />
                  </td>
                  <td className="erp-stage-table__td">
                    <input
                      type="datetime-local"
                      className="erp-stage-row__input"
                      value={startLocal}
                      onChange={(e) => setStartLocal(e.target.value)}
                    />
                  </td>
                  <td className="erp-stage-table__td">
                    <input
                      type="datetime-local"
                      className="erp-stage-row__input"
                      value={endLocal}
                      onChange={(e) => setEndLocal(e.target.value)}
                    />
                  </td>
                  <td className="erp-stage-table__td">
                    <div className="erp-stage-row__duration-display">
                      {calculateDuration(startLocal, endLocal)}
                    </div>
                  </td>
                  <td className="erp-stage-table__td">
                    <select
                      className="erp-stage-row__input"
                      value={attendedBy}
                      onChange={(e) => setAttendedBy(e.target.value)}
                    >
                      <option value="">Select…</option>
                      {assignableUsers.map((u) => (
                        <option key={String(u.id)} value={String(u.id)}>
                          {u.username}
                        </option>
                      ))}
                    </select>
                  </td>
                  {isDyeing ? (
                    <>
                      <td className="erp-stage-table__td">
                        <select
                          className="erp-stage-row__input"
                          value={mrsMatch}
                          onChange={(e) => setMrsMatch(e.target.value)}
                        >
                          <option value="">—</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </td>
                      <td className="erp-stage-table__td">
                        <select
                          className="erp-stage-row__input"
                          value={additionalDyes}
                          onChange={(e) => setAdditionalDyes(e.target.value)}
                        >
                          <option value="">—</option>
                          <option value="yes">Yes</option>
                          <option value="no">No</option>
                        </select>
                      </td>
                    </>
                  ) : null}
                  {isCompacting ? (
                    <td className="erp-stage-table__td">
                      <select
                        className="erp-stage-row__input"
                        value={ghsAchievable}
                        onChange={(e) => setGhsAchievable(e.target.value)}
                      >
                        <option value="">—</option>
                        <option value="yes">Yes</option>
                        <option value="no">No</option>
                      </select>
                    </td>
                  ) : null}
                  <td className="erp-stage-table__td">
                    <span className="erp-stage-row__status erp-stage-row__status--editing">
                      <Pencil size={10} aria-hidden /> Editing
                    </span>
                  </td>
                  <td className="erp-stage-table__td erp-stage-table__td--actions">
                    <div className="erp-stage-row__actions">
                      <button
                        type="button"
                        className="erp-stage-row__icon-btn"
                        onClick={handleCancel}
                        aria-label="Cancel"
                        title="Cancel"
                        disabled={savingAction !== null}
                      >
                        <X size={14} aria-hidden />
                      </button>
                      <button
                        type="button"
                        className="erp-stage-row__icon-btn erp-stage-row__icon-btn--save"
                        onClick={() => void handleSave()}
                        aria-label="Save entry"
                        title="Save entry"
                        disabled={savingAction !== null}
                      >
                        {savingAction === 'save' ? (
                          <Loader2 size={14} className="erp-stage-row__spin" aria-hidden />
                        ) : (
                          <Save size={14} aria-hidden />
                        )}
                      </button>
                      <button
                        type="button"
                        className="erp-stage-row__icon-btn erp-stage-row__icon-btn--complete"
                        onClick={() => void handleComplete()}
                        aria-label="Complete stage"
                        title="Complete stage"
                        disabled={savingAction !== null}
                      >
                        {savingAction === 'complete' ? (
                          <Loader2 size={14} className="erp-stage-row__spin" aria-hidden />
                        ) : (
                          <CheckCircle2 size={14} aria-hidden />
                        )}
                      </button>
                    </div>
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </div>

        {editing && weightAutoFilled ? (
          <div className="erp-stage-table-hint">
            <Link2 size={12} aria-hidden />
            {autoFillHintText} · weight is editable
          </div>
        ) : null}

        {formError ? (
          <div className="erp-stage-inline-panel__error" role="alert">
            {formError}
          </div>
        ) : null}
      </div>
    </div>
  );
}

function boolDisplay(v?: boolean): string {
  if (v === true) return 'Yes';
  if (v === false) return 'No';
  return '—';
}
