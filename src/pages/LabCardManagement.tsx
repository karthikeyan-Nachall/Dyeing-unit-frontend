import { useCallback, useEffect, useMemo, useState } from 'react';
import { useSearchParams, useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { labCardService, enquiryService, enquiryItemService, orderService } from '../services/api';
import type { LabCard, LabCardStatus, Enquiry, EnquiryItem } from '../types/types';
import {
  LAB_CARD_APPROVED_BY_OPTIONS,
  LAB_CARD_STATUS_OPTIONS,
  LAB_CARD_LOCK_MESSAGE,
  labCardStatusBadgeClass,
} from '../types/types';
import LabCardDocument from '../components/LabCardDocument';
import LabCardPreviewModal from '../components/LabCardPreviewModal';
import { exportLabCardToPdf } from '../utils/labCardPdf';
import {
  Plus,
  Pencil,
  Trash2,
  Eye,
  FileText,
  X,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Upload,
  CheckCircle2,
  XCircle,
  ArrowRightCircle,
} from 'lucide-react';
import { Select } from '../components/ui/select';
import { useAuth } from '../contexts/AuthContext';
import { getApiErrorMessage } from '../utils/utils';

const PAGE_SIZE = 10;

const STATUS_BADGE: Record<LabCardStatus, string> = {
  Draft: 'badge-info',
  'Under Review': 'badge-warning',
  Selected: 'badge-success',
  Rejected: 'badge-error',
  Hold: 'badge-pending',
};

const EDITABLE_STATUS_OPTIONS = LAB_CARD_STATUS_OPTIONS.filter((s) => s !== 'Selected');

const ACCEPT_IMAGES = 'image/jpeg,image/jpg,image/png,image/webp';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

function formatDateTime(val?: string) {
  if (!val) return '—';
  try {
    return new Date(val).toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    });
  } catch {
    return '—';
  }
}

type FormState = {
  customerName: string;
  customerAddress: string;
  poNo: string;
  dcNo: string;
  dcDate: string;
  fabric: string;
  color: string;
  observation: string;
  approvedBy: string;
  approvalDate: string;
  status: LabCardStatus;
  sampleImageUrl: string;
  signatureImageUrl: string;
};

const emptyForm = (): FormState => ({
  customerName: '',
  customerAddress: '',
  poNo: '',
  dcNo: '',
  dcDate: '',
  fabric: '',
  color: '',
  observation: '',
  approvedBy: '',
  approvalDate: '',
  status: 'Draft',
  sampleImageUrl: '',
  signatureImageUrl: '',
});

function formatEnquiryDisplay(enquiryId: number): string {
  return `ENQ${10000 + enquiryId}`;
}

function formatEnquirySubRef(enquiryId: number, lineNo?: number): string {
  return `${formatEnquiryDisplay(enquiryId)}-${lineNo ?? 1}`;
}

export default function LabCardManagement({ embedded = false }: { embedded?: boolean } = {}) {
  const { addToast } = useToast();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const canCreate = hasPermission('Lab', 'create');
  const canUpdate = hasPermission('Lab', 'update');
  const canDelete = hasPermission('Lab', 'delete');

  const [cards, setCards] = useState<LabCard[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [selectedEnquiryId, setSelectedEnquiryId] = useState('');
  const [selectedSubRef, setSelectedSubRef] = useState('');
  const [enquiryOptions, setEnquiryOptions] = useState<Enquiry[]>([]);
  const [enquiryItems, setEnquiryItems] = useState<EnquiryItem[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(true);
  const [creatingCard, setCreatingCard] = useState(false);
  const [page, setPage] = useState(0);
  const [editing, setEditing] = useState<LabCard | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [form, setForm] = useState<FormState>(emptyForm());
  const [previewCard, setPreviewCard] = useState<LabCard | null>(null);
  const [saving, setSaving] = useState(false);
  const [uploadingSample, setUploadingSample] = useState(false);
  const [uploadingSignature, setUploadingSignature] = useState(false);
  const [approvedByLine, setApprovedByLine] = useState<Map<string, LabCard>>(new Map());
  const [approvingId, setApprovingId] = useState<number | null>(null);
  const [movingId, setMovingId] = useState<number | null>(null);

  const resetPanel = () => {
    setEditing(null);
    setIsCreating(false);
    setForm(emptyForm());
  };

  const buildWhere = useCallback(() => {
    if (!selectedEnquiryId) return null;
    const clauses: object[] = [{ enquiryId: Number(selectedEnquiryId) }];
    if (selectedSubRef) {
      clauses.push({ enquirySubRef: selectedSubRef });
    }
    if (searchQuery.trim()) {
      const q = `%${searchQuery.trim()}%`;
      clauses.push({
        or: [
          { labCardNo: { ilike: q } },
          { enquirySubRef: { ilike: q } },
          { customerName: { ilike: q } },
          { fabric: { ilike: q } },
          { color: { ilike: q } },
        ],
      });
    }
    if (statusFilter) {
      clauses.push({ status: statusFilter });
    }
    if (clauses.length === 1) return clauses[0];
    return { and: clauses };
  }, [selectedEnquiryId, selectedSubRef, searchQuery, statusFilter]);

  const loadEnquiryOptions = useCallback(async () => {
    setLoadingEnquiries(true);
    try {
      const data = await enquiryService.getAll({
        order: ['createdAt DESC'],
        limit: 200,
      });
      setEnquiryOptions(data);
    } catch {
      addToast('error', 'Failed to load enquiries');
    } finally {
      setLoadingEnquiries(false);
    }
  }, [addToast]);

  useEffect(() => {
    void loadEnquiryOptions();
  }, [loadEnquiryOptions]);

  useEffect(() => {
    if (!selectedEnquiryId) {
      setEnquiryItems([]);
      setSelectedSubRef('');
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const enquiry = await enquiryService.getById(Number(selectedEnquiryId), {
          include: [{ relation: 'items' }],
        });
        if (!cancelled) {
          setEnquiryItems((enquiry.items ?? []) as EnquiryItem[]);
        }
      } catch {
        if (!cancelled) setEnquiryItems([]);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedEnquiryId]);

  const subLineOptions = useMemo(() => {
    const fromItems = enquiryItems.map((item) => ({
      value: formatEnquirySubRef(Number(selectedEnquiryId), item.lineNo),
      label: `${formatEnquirySubRef(Number(selectedEnquiryId), item.lineNo)}${item.id ? ` · Line #${item.id}` : ''}`,
    }));
    const fromCards = cards
      .map((c) => c.enquirySubRef)
      .filter((ref, i, arr) => ref && arr.indexOf(ref) === i);
    const merged = new Map<string, string>();
    fromItems.forEach((o) => merged.set(o.value, o.label));
    fromCards.forEach((ref) => {
      if (ref && !merged.has(ref)) merged.set(ref, ref);
    });
    return Array.from(merged.entries()).map(([value, label]) => ({ value, label }));
  }, [enquiryItems, cards, selectedEnquiryId]);

  const enquirySelectOptions = useMemo(
    () =>
      enquiryOptions.map((e) => ({
        value: String(e.id),
        label: `${formatEnquiryDisplay(e.id!)} · ${e.companyName || e.customerName || 'Enquiry'}`,
      })),
    [enquiryOptions],
  );

  const fetchCards = useCallback(async () => {
    const where = buildWhere();
    if (!where) {
      setCards([]);
      setTotalCount(0);
      setLoading(false);
      return;
    }
    setLoading(true);
    try {
      const [data, count] = await Promise.all([
        labCardService.getAll({
          where,
          order: ['createdAt DESC'],
          limit: PAGE_SIZE,
          skip: page * PAGE_SIZE,
        }),
        labCardService.count(where),
      ]);
      setCards(data);
      setTotalCount(count);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to load lab cards');
    } finally {
      setLoading(false);
    }
  }, [addToast, buildWhere, page]);

  useEffect(() => {
    if (!selectedEnquiryId) return;
    const t = setTimeout(() => void fetchCards(), 300);
    return () => clearTimeout(t);
  }, [fetchCards, selectedEnquiryId]);

  const refreshApprovedByLine = useCallback(async () => {
    if (!selectedEnquiryId) return;
    try {
      const selected = await labCardService.getAll({
        where: {
          and: [{ enquiryId: Number(selectedEnquiryId) }, { status: 'Selected' }],
        },
        order: ['selectedAt DESC'],
      });
      const map = new Map<string, LabCard>();
      selected.forEach((c) => {
        if (c.enquirySubRef && !map.has(c.enquirySubRef)) {
          map.set(c.enquirySubRef, c);
        }
      });
      setApprovedByLine(map);
    } catch {
      setApprovedByLine(new Map());
    }
  }, [selectedEnquiryId]);

  useEffect(() => {
    if (!selectedEnquiryId) {
      setApprovedByLine(new Map());
      return;
    }
    void refreshApprovedByLine();
  }, [selectedEnquiryId, totalCount, refreshApprovedByLine]);

  useEffect(() => {
    setPage(0);
  }, [searchQuery, statusFilter, selectedEnquiryId, selectedSubRef]);

  const handleCreateLabCardForLine = async () => {
    if (!selectedEnquiryId || !selectedSubRef) {
      addToast('warning', 'Select an enquiry and a sub line to add a new trial lab card');
      return;
    }
    const item = enquiryItems.find(
      (i) => formatEnquirySubRef(Number(selectedEnquiryId), i.lineNo) === selectedSubRef,
    );
    if (!item?.id) {
      addToast('error', 'Could not find enquiry line for this sub ID');
      return;
    }
    setCreatingCard(true);
    try {
      const card = await labCardService.createFromContext({
        enquiryId: Number(selectedEnquiryId),
        enquiryItemId: item.id,
      });
      openEdit(card);
      addToast('success', `Lab Card ${card.labCardNo} created`);
      void fetchCards();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to create lab card');
    } finally {
      setCreatingCard(false);
    }
  };

  /** Workflow embed: auto-select enquiry + sub line */
  useEffect(() => {
    if (!embedded) return;
    const enquiryId = searchParams.get('enquiryId');
    const enquiryItemId = searchParams.get('enquiryItemId');
    if (enquiryId) setSelectedEnquiryId(enquiryId);
    if (!enquiryId || !enquiryItemId || enquiryItems.length === 0) return;
    const item = enquiryItems.find((i) => String(i.id) === enquiryItemId);
    if (item) setSelectedSubRef(formatEnquirySubRef(Number(enquiryId), item.lineNo));
  }, [embedded, searchParams, enquiryItems]);

  /** Deep link from Rate Calculator (legacy create=1) — guarded against double create */
  useEffect(() => {
    const create = searchParams.get('create');
    const openId = searchParams.get('open');
    const enquiryId = searchParams.get('enquiryId');
    const enquiryItemId = searchParams.get('enquiryItemId');
    const mlrId = searchParams.get('mlrId');

    if (openId && enquiryId) {
      setSelectedEnquiryId(enquiryId);
      void (async () => {
        try {
          const card = await labCardService.getById(Number(openId));
          openEdit(card);
          if (enquiryItemId) {
            const item = await enquiryItemService.getById(Number(enquiryItemId)).catch(() => null);
            if (item) {
              setSelectedSubRef(formatEnquirySubRef(Number(enquiryId), item.lineNo));
            }
          }
          setSearchParams({}, { replace: true });
        } catch {
          /* card list will load normally */
        }
      })();
      return;
    }

    if (create !== '1' || !enquiryId || !enquiryItemId) return;

    const guardKey = `lab-card-create:${enquiryId}:${enquiryItemId}:${mlrId ?? ''}`;
    if (sessionStorage.getItem(guardKey)) return;
    sessionStorage.setItem(guardKey, '1');

    setSelectedEnquiryId(enquiryId);

    let cancelled = false;
    void (async () => {
      try {
        const card = await labCardService.createFromContext({
          enquiryId: Number(enquiryId),
          enquiryItemId: Number(enquiryItemId),
          mlrId: mlrId ? Number(mlrId) : undefined,
        });
        if (cancelled) return;
        const item = await enquiryItemService.getById(Number(enquiryItemId)).catch(() => null);
        if (item) {
          setSelectedSubRef(formatEnquirySubRef(Number(enquiryId), item.lineNo));
        }
        openEdit(card);
        addToast('success', `Lab Card ${card.labCardNo} created from MLR context`);
        setSearchParams({}, { replace: true });
      } catch (err: unknown) {
        sessionStorage.removeItem(guardKey);
        if (!cancelled) {
          addToast('error', getApiErrorMessage(err, 'Failed to create lab card'));
        }
      }
    })();
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const openEdit = (c: LabCard) => {
    setEditing(c);
    setIsCreating(false);
    setForm({
      customerName: c.customerName || '',
      customerAddress: c.customerAddress || '',
      poNo: c.poNo || '',
      dcNo: c.dcNo || '',
      dcDate: c.dcDate ? c.dcDate.slice(0, 10) : '',
      fabric: c.fabric || '',
      color: c.color || '',
      observation: c.observation || '',
      approvedBy: c.approvedBy || '',
      approvalDate: c.approvalDate ? c.approvalDate.slice(0, 10) : '',
      status: c.status || 'Draft',
      sampleImageUrl: c.sampleImageUrl || '',
      signatureImageUrl: c.signatureImageUrl || '',
    });
  };

  const previewDraft = useMemo((): LabCard | null => {
    if (!editing && !isCreating) return null;
    const base = editing ?? {
      labCardNo: 'LC-DRAFT',
      enquiryId: 0,
      enquiryItemId: 0,
      enquirySubRef: '—',
    };
    return {
      ...base,
      ...form,
      dcDate: form.dcDate || base.dcDate,
      approvalDate: form.approvalDate || base.approvalDate,
    } as LabCard;
  }, [editing, isCreating, form]);

  const handleImageUpload = async (
    file: File,
    kind: 'sample' | 'signature',
  ) => {
    if (!ACCEPT_IMAGES.split(',').some((m) => file.type === m.trim())) {
      addToast('error', 'Only JPG, JPEG, PNG, and WEBP images are allowed');
      return;
    }
    const setBusy = kind === 'sample' ? setUploadingSample : setUploadingSignature;
    setBusy(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const { url } = await labCardService.uploadImage({
        dataUrl,
        kind,
        labCardId: editing?.id,
      });
      if (kind === 'sample') {
        setForm((f) => ({ ...f, sampleImageUrl: url }));
      } else {
        setForm((f) => ({ ...f, signatureImageUrl: url }));
      }
      addToast('success', `${kind === 'sample' ? 'Sample' : 'Signature'} image uploaded`);
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Upload failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSave = async () => {
    if (!editing?.id) return;
    if (form.status === 'Selected') {
      addToast('error', 'Selected Lab Card is locked. Deselect before editing.');
      return;
    }
    setSaving(true);
    try {
      await labCardService.patch(editing.id, {
        customerName: form.customerName,
        customerAddress: form.customerAddress,
        poNo: form.poNo,
        dcNo: form.dcNo,
        dcDate: form.dcDate || undefined,
        fabric: form.fabric,
        color: form.color,
        observation: form.observation,
        approvedBy: form.approvedBy || undefined,
        approvalDate: form.approvalDate || undefined,
        status: form.status,
        sampleImageUrl: form.sampleImageUrl || undefined,
        signatureImageUrl: form.signatureImageUrl || undefined,
      });
      addToast('success', 'Lab Card saved');
      resetPanel();
      void fetchCards();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Save failed');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: number) => {
    if (!confirm('Delete this lab card?')) return;
    try {
      await labCardService.delete(id);
      addToast('success', 'Lab Card deleted');
      if (editing?.id === id) resetPanel();
      void fetchCards();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Delete failed');
    }
  };

  const advanceStatus = async (id: number, status: LabCardStatus) => {
    try {
      await labCardService.patch(id, { status });
      addToast('success', `Status updated to ${status}`);
      if (editing?.id === id) {
        setForm((f) => ({ ...f, status }));
        setEditing((e) => (e ? { ...e, status } : e));
      }
      void fetchCards();
      void refreshApprovedByLine();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Status update failed');
    }
  };

  const handleApproveForLine = async (card: LabCard) => {
    if (!card.id) return;
    const siblingCount = cards.filter((c) => c.enquirySubRef === card.enquirySubRef).length;
    const existing = approvedByLine.get(card.enquirySubRef);
    const message = existing
      ? `Select ${card.labCardNo} for ${card.enquirySubRef}? This replaces ${existing.labCardNo} and locks Rate Calculation for this sub line.`
      : siblingCount > 1
        ? `Select ${card.labCardNo} for ${card.enquirySubRef}? Rate Calculation will be locked for this sub line.`
        : `Select ${card.labCardNo} for ${card.enquirySubRef}? Rate Calculation will be locked.`;
    if (!confirm(message)) return;

    setApprovingId(card.id);
    try {
      const selectedBy =
        editing?.id === card.id && form.approvedBy ? form.approvedBy : 'Admin';
      const updated = await labCardService.selectForLine(card.id, { selectedBy });
      addToast('success', `${updated.labCardNo} selected for ${updated.enquirySubRef}`);
      if (editing?.id === card.id) {
        setForm((f) => ({
          ...f,
          status: 'Selected',
          approvedBy: updated.selectedBy ?? selectedBy,
          approvalDate: updated.selectedAt?.slice(0, 10) ?? new Date().toISOString().slice(0, 10),
        }));
        setEditing((e) => (e ? { ...e, ...updated } : e));
      }
      void fetchCards();
      void refreshApprovedByLine();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Selection failed');
    } finally {
      setApprovingId(null);
    }
  };

  const handleDeselect = async (card: LabCard) => {
    if (!card.id) return;
    if (!confirm(`Deselect ${card.labCardNo}? Rate Calculation will be unlocked for ${card.enquirySubRef}.`)) {
      return;
    }
    setApprovingId(card.id);
    try {
      const updated = await labCardService.deselectForLine(card.id);
      addToast('success', `${updated.labCardNo} deselected — rate calculation open again`);
      if (editing?.id === card.id) {
        setForm((f) => ({ ...f, status: 'Draft' }));
        setEditing((e) => (e ? { ...e, ...updated } : e));
      }
      void fetchCards();
      void refreshApprovedByLine();
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Deselect failed');
    } finally {
      setApprovingId(null);
    }
  };

  const handleMoveToQuotation = async (card: LabCard) => {
    if (!card.id) return;
    setMovingId(card.id);
    try {
      const fresh = await labCardService.getById(card.id);
      if (fresh.status !== 'Selected') {
        addToast('error', 'Select this lab card before moving to quotation');
        return;
      }

      const savedMlr = await enquiryService.getSavedMlr(fresh.enquiryId, fresh.enquiryItemId);
      if (!savedMlr) {
        addToast('error', 'Save rate calculation in Rate Calculator before moving to quotation');
        return;
      }

      const existingQuotes = await orderService.getAll({
        where: { enquiryItemId: fresh.enquiryItemId, orderType: 'QUOTATION' },
        order: ['quotationVersion DESC'],
        limit: 1,
      });
      if (existingQuotes.length > 0) {
        const q = existingQuotes[0];
        addToast('info', 'Quotation already exists — opening quotation stage');
        if (embedded) {
          navigate(
            `/enquiry/${fresh.enquiryId}/items/${fresh.enquiryItemId}?stage=quotation&quotationOrderId=${q.id}`,
          );
        } else {
          navigate(
            `/quotation-workflow?enquiryId=${fresh.enquiryId}&enquiryItemId=${fresh.enquiryItemId}&quotationOrderId=${q.id}&quotationWorkflow=1`,
          );
        }
        return;
      }

      const result = await labCardService.moveToQuotation(card.id);
      addToast('success', `Quotation ${result.order.orderNo} created from lab card`);
      if (embedded) {
        navigate(
          `/enquiry/${result.enquiryId}/items/${result.enquiryItemId}?stage=quotation&quotationOrderId=${result.order.id}`,
        );
      } else {
        navigate(
          `/quotation-workflow?enquiryId=${result.enquiryId}&enquiryItemId=${result.enquiryItemId}&quotationOrderId=${result.order.id}&quotationWorkflow=1`,
        );
      }
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Move to quotation failed'));
    } finally {
      setMovingId(null);
    }
  };

  const canSelectCard = (card: LabCard) =>
    canUpdate && !!card.id && card.status !== 'Selected' && card.status !== 'Hold';

  const canDeselectCard = (card: LabCard) => canUpdate && !!card.id && card.status === 'Selected';

  const isSubLineLocked = (subRef: string) => approvedByLine.has(subRef);

  const handleDownloadPdf = async (card: LabCard) => {
    await exportLabCardToPdf(card, addToast);
  };

  const formReadOnly = !canUpdate || form.status === 'Selected';

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <>
      {!embedded ? (
      <Header
        breadcrumbs={[{ label: 'Lab' }, { label: 'Lab Cards', active: true }]}
        searchPlaceholder={selectedEnquiryId ? 'Search lab cards for this enquiry…' : 'Select an enquiry first'}
        onSearch={setSearchQuery}
        showSearch={!!selectedEnquiryId}
        actions={
          <>
            {selectedEnquiryId ? (
              <span className="badge badge-processing" style={{ padding: '8px 14px', fontSize: '13px' }}>
                <ClipboardList size={14} /> {totalCount} card{totalCount !== 1 ? 's' : ''} · {formatEnquiryDisplay(Number(selectedEnquiryId))}
              </span>
            ) : null}
            {!editing && !isCreating && canCreate && (
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => navigate('/rate-calculator')}
              >
                Create from Rate Calculator
              </button>
            )}
          </>
        }
      />
      ) : null}

      <div className={embedded ? 'workflow-embedded-module' : 'page-content'}>
        <div
          className={editing || isCreating ? 'page-grid' : ''}
          style={editing || isCreating ? { gridTemplateColumns: '1fr 420px' } : undefined}
        >
          <div className="table-container">
            <div className="table-header" style={{ flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ fontSize: 16, fontWeight: 700, margin: 0 }}>Lab Cards</h3>
                <span style={{ fontSize: 12, color: 'var(--color-text-muted)' }}>
                  Select an enquiry to view trial cards — multiple cards allowed per sub line
                </span>
              </div>
              <div
                style={{
                  marginLeft: 'auto',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 10,
                  alignItems: 'center',
                }}
              >
                <div style={{ minWidth: 260 }}>
                  <Select
                    value={selectedEnquiryId}
                    onValueChange={(v) => {
                      setSelectedEnquiryId(String(v));
                      setSelectedSubRef('');
                      resetPanel();
                    }}
                    placeholder={loadingEnquiries ? 'Loading enquiries…' : 'Select enquiry number'}
                    options={enquirySelectOptions}
                  />
                </div>
                {selectedEnquiryId ? (
                  <>
                    <div style={{ minWidth: 200 }}>
                      <Select
                        value={selectedSubRef}
                        onValueChange={(v) => setSelectedSubRef(String(v))}
                        placeholder="All sub lines"
                        options={[
                          { value: '', label: 'All sub lines' },
                          ...subLineOptions,
                        ]}
                      />
                    </div>
                    <div style={{ width: 160 }}>
                      <Select
                        value={statusFilter}
                        onValueChange={(v) => setStatusFilter(String(v))}
                        placeholder="All statuses"
                        options={[
                          { value: '', label: 'All statuses' },
                          ...LAB_CARD_STATUS_OPTIONS.map((s) => ({ value: s, label: s })),
                        ]}
                      />
                    </div>
                    {canCreate && selectedSubRef ? (
                      <button
                        type="button"
                        className="btn btn-primary"
                        disabled={creatingCard || isSubLineLocked(selectedSubRef)}
                        title={
                          isSubLineLocked(selectedSubRef) ? LAB_CARD_LOCK_MESSAGE : undefined
                        }
                        onClick={() => void handleCreateLabCardForLine()}
                      >
                        <Plus size={14} /> {creatingCard ? 'Creating…' : 'New trial card'}
                      </button>
                    ) : null}
                  </>
                ) : null}
              </div>
            </div>

            {selectedEnquiryId && approvedByLine.size > 0 ? (
              <div
                style={{
                  padding: '12px 16px',
                  background: '#f0fdf4',
                  borderBottom: '1px solid #bbf7d0',
                  display: 'flex',
                  flexWrap: 'wrap',
                  gap: 8,
                  alignItems: 'center',
                }}
              >
                <CheckCircle2 size={16} color="#16a34a" />
                <span style={{ fontWeight: 600, color: '#166534', fontSize: 13 }}>
                  Selected for this enquiry (Rate Calculation locked):
                </span>
                {Array.from(approvedByLine.entries())
                  .filter(([subRef]) => !selectedSubRef || subRef === selectedSubRef)
                  .map(([subRef, card]) => (
                    <span key={subRef} className="badge badge-success" style={{ fontSize: 12 }}>
                      {subRef} · {card.labCardNo}
                    </span>
                  ))}
              </div>
            ) : null}

            {!selectedEnquiryId ? (
              <div className="empty-state" style={{ padding: 48 }}>
                <p style={{ fontSize: 15, fontWeight: 600, marginBottom: 8 }}>Select an enquiry number</p>
                <p style={{ color: 'var(--color-text-muted)', maxWidth: 420, margin: '0 auto' }}>
                  Choose an enquiry above to see its lab cards. Each enquiry sub line (e.g. ENQ10001-1) can have
                  multiple trial lab cards.
                </p>
              </div>
            ) : (
            <>
            <table className="data-table">
              <thead>
                <tr>
                  <th>Lab Card No</th>
                  <th>Enquiry ID</th>
                  <th>Enq Sub ID</th>
                  <th>Customer</th>
                  <th>Fabric</th>
                  <th>Color</th>
                  <th>Status</th>
                  <th>Created</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {loading ? (
                  <tr>
                    <td colSpan={9}>
                      <LoadingSpinner />
                    </td>
                  </tr>
                ) : cards.length === 0 ? (
                  <tr>
                    <td colSpan={9} className="empty-state">
                      <p>
                        No lab cards for {formatEnquiryDisplay(Number(selectedEnquiryId))}
                        {selectedSubRef ? ` · ${selectedSubRef}` : ''}. Create one from Rate Calculator or use
                        &quot;New trial card&quot; when a sub line is selected.
                      </p>
                    </td>
                  </tr>
                ) : (
                  cards.map((c) => {
                    const isApprovedForLine = approvedByLine.get(c.enquirySubRef)?.id === c.id;
                    return (
                    <tr
                      key={c.id}
                      className={editing?.id === c.id ? 'active-row' : ''}
                      style={
                        isApprovedForLine
                          ? { boxShadow: 'inset 3px 0 0 #22c55e', background: 'rgba(34, 197, 94, 0.04)' }
                          : undefined
                      }
                    >
                      <td style={{ fontWeight: 700 }}>
                        {c.labCardNo}
                        {isApprovedForLine ? (
                          <span
                            className="badge badge-success"
                            style={{ marginLeft: 8, fontSize: 10, verticalAlign: 'middle' }}
                          >
                            Selected
                          </span>
                        ) : null}
                      </td>
                      <td>ENQ{10000 + c.enquiryId}</td>
                      <td>{c.enquirySubRef}</td>
                      <td>{c.customerName || '—'}</td>
                      <td>{c.fabric || '—'}</td>
                      <td>{c.color || '—'}</td>
                      <td>
                        <span className={`badge ${STATUS_BADGE[c.status ?? 'Draft'] ?? labCardStatusBadgeClass(c.status)}`}>
                          {c.status ?? 'Draft'}
                        </span>
                      </td>
                      <td>{formatDateTime(c.createdAt)}</td>
                      <td>
                        <div className="action-btns">
                          <button
                            type="button"
                            className="action-btn"
                            title="View / Edit"
                            onClick={() => openEdit(c)}
                          >
                            {canUpdate ? <Pencil size={14} /> : <Eye size={14} />}
                          </button>
                          <button
                            type="button"
                            className="action-btn"
                            title="Preview"
                            onClick={() => setPreviewCard(c)}
                          >
                            <Eye size={14} />
                          </button>
                          <button
                            type="button"
                            className="action-btn"
                            title="Download PDF"
                            onClick={() => void handleDownloadPdf(c)}
                          >
                            <FileText size={14} />
                          </button>
                          {canSelectCard(c) && !isSubLineLocked(c.enquirySubRef) && (
                            <button
                              type="button"
                              className="action-btn"
                              title="Select for enquiry sub line"
                              disabled={approvingId === c.id}
                              onClick={() => void handleApproveForLine(c)}
                              style={{ color: '#16a34a' }}
                            >
                              <CheckCircle2 size={14} />
                            </button>
                          )}
                          {canDeselectCard(c) && (
                            <button
                              type="button"
                              className="action-btn"
                              title="Deselect lab card"
                              disabled={approvingId === c.id}
                              onClick={() => void handleDeselect(c)}
                              style={{ color: '#dc2626' }}
                            >
                              <XCircle size={14} />
                            </button>
                          )}
                          {c.status === 'Selected' && (
                            <button
                              type="button"
                              className="action-btn"
                              title="Move to quotation"
                              disabled={movingId === c.id}
                              onClick={() => void handleMoveToQuotation(c)}
                              style={{ color: '#2563eb' }}
                            >
                              <ArrowRightCircle size={14} />
                            </button>
                          )}
                          {canDelete && (
                            <button
                              type="button"
                              className="action-btn danger"
                              title="Delete"
                              onClick={() => c.id && void handleDelete(c.id)}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                    );
                  })
                )}
              </tbody>
            </table>

            {totalPages > 1 && (
              <div className="table-pagination">
                <span className="table-pagination-info">
                  Page {page + 1} of {totalPages}
                </span>
                <div className="table-pagination-btns">
                  <button type="button" disabled={page === 0} onClick={() => setPage(page - 1)}>
                    <ChevronLeft size={14} />
                  </button>
                  <button
                    type="button"
                    disabled={page >= totalPages - 1}
                    onClick={() => setPage(page + 1)}
                  >
                    <ChevronRight size={14} />
                  </button>
                </div>
              </div>
            )}
            </>
            )}
          </div>

          {editing && (
            <div
              className="card"
              style={{
                position: 'sticky',
                top: 24,
                maxHeight: 'calc(100vh - 48px)',
                overflowY: 'auto',
                padding: 20,
              }}
            >
              <div className="form-panel-header">
                <div>
                  <h3 className="form-panel-header__title">{editing.labCardNo}</h3>
                  <span className="form-panel-header__subtitle">
                    {editing.enquirySubRef} · {editing.mlrCode || 'No MLR'}
                  </span>
                </div>
                <button type="button" className="form-panel-header__close action-btn" onClick={resetPanel}>
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Customer Name</label>
                  <input
                    className="form-input"
                    value={form.customerName}
                    onChange={(e) => setForm({ ...form, customerName: e.target.value })}
                    disabled={formReadOnly}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Customer Address</label>
                  <textarea
                    className="form-input"
                    rows={2}
                    value={form.customerAddress}
                    onChange={(e) => setForm({ ...form, customerAddress: e.target.value })}
                    disabled={formReadOnly}
                  />
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label">P.O. / Lot No</label>
                    <input
                      className="form-input"
                      value={form.poNo}
                      onChange={(e) => setForm({ ...form, poNo: e.target.value })}
                      disabled={formReadOnly}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">DC No</label>
                    <input
                      className="form-input"
                      value={form.dcNo}
                      onChange={(e) => setForm({ ...form, dcNo: e.target.value })}
                      disabled={formReadOnly}
                    />
                  </div>
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
                  <div className="form-group">
                    <label className="form-label">DC Date</label>
                    <input
                      type="date"
                      className="form-input"
                      value={form.dcDate}
                      onChange={(e) => setForm({ ...form, dcDate: e.target.value })}
                      disabled={formReadOnly}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Fabric</label>
                    <input
                      className="form-input"
                      value={form.fabric}
                      onChange={(e) => setForm({ ...form, fabric: e.target.value })}
                      disabled={formReadOnly}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Color</label>
                  <input
                    className="form-input"
                    value={form.color}
                    onChange={(e) => setForm({ ...form, color: e.target.value })}
                    disabled={formReadOnly}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Sample Fabric Image</label>
                  {form.sampleImageUrl ? (
                    <img
                      src={
                        form.sampleImageUrl.startsWith('http') || form.sampleImageUrl.startsWith('data:')
                          ? form.sampleImageUrl
                          : `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'}${form.sampleImageUrl}`
                      }
                      alt="Sample"
                      style={{ maxWidth: '100%', maxHeight: 120, marginBottom: 8, borderRadius: 6 }}
                    />
                  ) : null}
                  {canUpdate && !formReadOnly && (
                    <label className="btn btn-secondary btn-full" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingSample ? 'Uploading…' : 'Upload swatch'}
                      <input
                        type="file"
                        accept={ACCEPT_IMAGES}
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleImageUpload(f, 'sample');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Observation</label>
                  <textarea
                    className="form-input"
                    rows={3}
                    placeholder="Shade Matched, Slightly Dark, Re-Dye Required…"
                    value={form.observation}
                    onChange={(e) => setForm({ ...form, observation: e.target.value })}
                    disabled={formReadOnly}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Approved By</label>
                  <Select
                    value={form.approvedBy}
                    onValueChange={(v) => setForm({ ...form, approvedBy: v })}
                    placeholder="Select approver"
                    disabled={formReadOnly}
                    options={LAB_CARD_APPROVED_BY_OPTIONS.map((o) => ({ value: o, label: o }))}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Approval Date</label>
                  <input
                    type="date"
                    className="form-input"
                    value={form.approvalDate}
                    onChange={(e) => setForm({ ...form, approvalDate: e.target.value })}
                    disabled={formReadOnly}
                  />
                </div>

                <div className="form-group">
                  <label className="form-label">Signature Image</label>
                  {form.signatureImageUrl ? (
                    <img
                      src={
                        form.signatureImageUrl.startsWith('http') || form.signatureImageUrl.startsWith('data:')
                          ? form.signatureImageUrl
                          : `${import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000'}${form.signatureImageUrl}`
                      }
                      alt="Signature"
                      style={{ maxHeight: 48, marginBottom: 8 }}
                    />
                  ) : null}
                  {canUpdate && !formReadOnly && (
                    <label className="btn btn-secondary btn-full" style={{ cursor: 'pointer' }}>
                      <Upload size={14} /> {uploadingSignature ? 'Uploading…' : 'Upload signature'}
                      <input
                        type="file"
                        accept={ACCEPT_IMAGES}
                        hidden
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleImageUpload(f, 'signature');
                          e.target.value = '';
                        }}
                      />
                    </label>
                  )}
                </div>

                <div className="form-group">
                  <label className="form-label">Status</label>
                  {form.status === 'Selected' ? (
                    <span className={`badge ${STATUS_BADGE.Selected}`}>Selected</span>
                  ) : (
                    <Select
                      value={form.status}
                      onValueChange={(v) => setForm({ ...form, status: v as LabCardStatus })}
                      disabled={formReadOnly}
                      options={EDITABLE_STATUS_OPTIONS.map((s) => ({ value: s, label: s }))}
                    />
                  )}
                </div>

                {previewDraft && (
                  <div style={{ marginTop: 8 }}>
                    <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>
                      LIVE PREVIEW
                    </div>
                    <div style={{ transform: 'scale(0.42)', transformOrigin: 'top left', width: '238%', marginBottom: -280 }}>
                      <LabCardDocument card={previewDraft} />
                    </div>
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8, marginTop: 16, paddingTop: 16, borderTop: '1px solid #e2e8f0' }}>
                {form.status === 'Selected' ? (
                  <p style={{ fontSize: 12, color: '#64748b', margin: 0 }}>{LAB_CARD_LOCK_MESSAGE}</p>
                ) : null}
                {canUpdate && !formReadOnly && (
                  <button type="button" className="btn btn-primary btn-full" disabled={saving} onClick={() => void handleSave()}>
                    {saving ? 'Saving…' : 'Save Lab Card'}
                  </button>
                )}
                <button type="button" className="btn btn-secondary btn-full" onClick={() => setPreviewCard({ ...editing, ...form } as LabCard)}>
                  <Eye size={14} /> Preview
                </button>
                {editing.id && canSelectCard({ ...editing, ...form, status: form.status }) &&
                  !isSubLineLocked(editing.enquirySubRef) && (
                  <button
                    type="button"
                    className="btn btn-success btn-full"
                    disabled={approvingId === editing.id}
                    onClick={() => void handleApproveForLine({ ...editing, ...form } as LabCard)}
                  >
                    <CheckCircle2 size={14} /> Select
                  </button>
                )}
                {editing.id && canDeselectCard({ ...editing, ...form, status: form.status }) && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    disabled={approvingId === editing.id}
                    onClick={() => void handleDeselect({ ...editing, ...form } as LabCard)}
                  >
                    <XCircle size={14} /> Deselect Lab Card
                  </button>
                )}
                {editing.id && form.status === 'Selected' && (
                  <button
                    type="button"
                    className="btn btn-primary btn-full"
                    disabled={movingId === editing.id}
                    onClick={() => void handleMoveToQuotation({ ...editing, ...form } as LabCard)}
                  >
                    <ArrowRightCircle size={14} /> Move To Quotation
                  </button>
                )}
                {editing.id && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    onClick={() => void handleDownloadPdf({ ...editing, ...form } as LabCard)}
                  >
                    <FileText size={14} /> Download PDF
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>

      <LabCardPreviewModal
        card={previewCard}
        onClose={() => setPreviewCard(null)}
        addToast={addToast}
      />
    </>
  );
}
