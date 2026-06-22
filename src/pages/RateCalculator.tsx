import { useEffect, useState, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../contexts/AuthContext';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import {
  customerService,
  colorService,
  mlrService,
  rateCalculatorService,
  processStageService,
  chemicalService,
  dyeService,
  rateCalculatorQueueService,
  enquiryService,
  chemicalUsageService,
  fabricService,
  mlrRecipeHistoryService,
  labCardService,
  processRouteService,
  finishRouteService,
} from '../services/api';
import type {
  CustomerMaster,
  ColorMaster,
  MlrMaster,
  ProcessStageMaster,
  ChemicalMaster,
  DyeMaster,
  FabricMaster,
  RateCalculatorQueueRow,
  MlrRecipeHistory,
  ProcessRoute,
  FinishRoute,
} from '../types/types';
import { ENQUIRY_STATUS, LAB_CARD_LOCK_MESSAGE, labCardStatusBadgeClass } from '../types/types';
import { formatCurrency, formatNumber, getApiErrorMessage } from '../utils/utils';
import {
  buildStagesFromChemicalUsages,
  type StageData,
  type UsageRow,
} from '../utils/recipeConstruction';
import {
  Calculator,
  FileText,
  FileSpreadsheet,
  Save,
  BarChart3,
  Plus,
  Trash2,
  ChevronDown,
  ChevronUp,
  Eye,
  X,
  History,
  Clock,
  Pencil,
  Search,
  ArrowLeft,
  FileCheck,
  Building2,
  Layers,
  Palette,
  Filter,
  ChevronLeft,
  ChevronRight,
  Download,
  Droplets,
  Users,
  FlaskConical,
  ClipboardCheck,
} from 'lucide-react';
import { Select } from "../components/ui/select";


import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import RateCalculatorPreview from '../components/RateCalculatorPreview';
import SearchableItemSelect from '../components/SearchableItemSelect';
import RecipeEditor from '../components/RecipeEditor';
import MlrHistoryPreviewModal from '../components/MlrHistoryPreviewModal';
import RateCalculatorEnquiryDetail from '../components/RateCalculatorEnquiryDetail';
import ReadonlyFormValue from '../components/ReadonlyFormValue';
import type { SelectOption } from '../components/SearchableItemSelect';
import { exportMlrHistoryRowToPdf } from '../utils/mlrHistoryPdf';
import { companyExcelHeaderRows, drawCompanyPdfHeader, getCompanyBranding } from '../utils/companyBranding';

const QUEUE_PAGE_SIZE = 10;

const QUEUE_ITEM_STATUS_TABS: { label: string; value: number }[] = [
  { label: ENQUIRY_STATUS[3], value: 3 },
  { label: ENQUIRY_STATUS[4], value: 4 },
];

const LOT_STATUS_FILTER_OPTIONS = [
  { value: '', label: 'All lot statuses' },
  { value: 'Lot Not Received', label: 'Lot Not Received' },
  { value: 'Lot In', label: 'Lot In' },
  { value: 'Lot Out', label: 'Lot Out' },
];

const LOT_STATUS_ROW_OPTIONS = [
  { value: 'Lot Not Received', label: 'Lot Not Received' },
  { value: 'Lot In', label: 'Lot In' },
  { value: 'Lot Out', label: 'Lot Out' },
];

export default function RateCalculator({ embedded = false }: { embedded?: boolean } = {}) {
  const { addToast } = useToast();
  const { hasPermission } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  
  const canRead = hasPermission('RateCalculator', 'read');
  const canCalculate = hasPermission('RateCalculator', 'create') || hasPermission('RateCalculator', 'update');
  const canSave = hasPermission('RateCalculator', 'create');
  const canUpdate = hasPermission('RateCalculator', 'update');
  const canCreateLabCard = hasPermission('Lab', 'create');
  const canChangeEnquiryStatus = hasPermission('Enquiry', 'change_status');
  const canUpdateEnquiry = hasPermission('Enquiry', 'update');

  /* dropdown data */
  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [fabrics, setFabrics] = useState<FabricMaster[]>([]);
  const [mlrs, setMlrs] = useState<MlrMaster[]>([]);

  const [creatingLabCard, setCreatingLabCard] = useState(false);
  const [lineRateSaved, setLineRateSaved] = useState(false);
  const [searchParams, setSearchParams] = useSearchParams();
  const enquiryIdParam = searchParams.get('enquiryId');
  const enquiryItemIdParam = searchParams.get('enquiryItemId');
  const editMlrHistoryIdParam = searchParams.get('editMlrHistoryId');

  const [calculatorSection, setCalculatorSection] = useState<'queue' | 'form'>('queue');
  /** Queue row pending Rate Calculator — user must confirm via enquiry detail first. */
  const [pendingQueueRow, setPendingQueueRow] = useState<RateCalculatorQueueRow | null>(null);
  /** MLR History edit: lock customer / fabric / color / MLR selectors (recipe stays editable). */
  const [mlrHistoryMasterLocked, setMlrHistoryMasterLocked] = useState(false);
  /** Snapshot MLR code from history row so readonly field shows MLR100011 even if master list omits it. */
  const [mlrHistoryLockedMlrCode, setMlrHistoryLockedMlrCode] = useState<string | null>(null);
  const [queueRows, setQueueRows] = useState<RateCalculatorQueueRow[]>([]);
  const [queueTotal, setQueueTotal] = useState(0);
  const [queueListLoading, setQueueListLoading] = useState(false);
  const [queuePage, setQueuePage] = useState(0);
  const [queueSearchInput, setQueueSearchInput] = useState('');
  const [queueSearchApplied, setQueueSearchApplied] = useState('');
  const [lotStatusFilter, setLotStatusFilter] = useState('');
  /** enquiry_item.status filter for queue (3 = forwarded, 4 = rate calculated) */
  const [queueItemStatusFilter, setQueueItemStatusFilter] = useState(3);

  const [queueMode, setQueueMode] = useState(false);
  const [queueColors, setQueueColors] = useState<ColorMaster[]>([]);
  const [queueMlrs, setQueueMlrs] = useState<MlrMaster[]>([]);
  const [contextLoading, setContextLoading] = useState(false);
  const [queueCompanyLabel, setQueueCompanyLabel] = useState<string | null>(null);
  const [lineLockInfo, setLineLockInfo] = useState<{
    locked: boolean;
    message: string | null;
  }>({ locked: false, message: null });

  const [contextFabricName, setContextFabricName] = useState<string | null>(null);
  const [contextProcessRouteIds, setContextProcessRouteIds] = useState<number[]>([]);
  const [contextFinishRouteIds, setContextFinishRouteIds] = useState<number[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);
  const [selectedFabricId, setSelectedFabricId] = useState<number | null>(null);

  const [mlrHistoryRows, setMlrHistoryRows] = useState<MlrRecipeHistory[]>([]);
  const [mlrHistoryLoading, setMlrHistoryLoading] = useState(false);
  const [mlrHistorySearch, setMlrHistorySearch] = useState('');
  const [previewingMlrHistory, setPreviewingMlrHistory] = useState<MlrRecipeHistory | null>(null);
  const mlrHistoryHydratedRef = useRef('');

  const skipClearOnCustomerChangeRef = useRef(false);
  /** Skip fabric→color clear when hydrating queue / MLR history edit in one tick. */
  const suppressCascadeRef = useRef(false);
  const lastLoadedContextKeyRef = useRef('');

  const [chemicals, setChemicals] = useState<ChemicalMaster[]>([]);
  const [dyes, setDyes] = useState<DyeMaster[]>([]);
  const [allProcessStages, setAllProcessStages] = useState<ProcessStageMaster[]>([]);

  /* form state */
  const [customerId, setCustomerId] = useState<string>('');
  const [selectedColorId, setSelectedColorId] = useState<number | null>(null);
  const [selectedMlrId, setSelectedMlrId] = useState<number | null>(null);

  /* editable stages state */
  const [stages, setStages] = useState<StageData[]>([]);
  const [hasCalculated, setHasCalculated] = useState(false);

  /* loading state */
  const [calculating, setCalculating] = useState(false);
  const [showPreview, setShowPreview] = useState(false);
  const [showMlrHistory, setShowMlrHistory] = useState(false);
  const [savingRecipe, setSavingRecipe] = useState(false);

  /* New MLR Creation State */
  const [isCreatingMlr, setIsCreatingMlr] = useState(false);

  const formatDateTime = (dateVal?: string | Date | number) => {
    if (!dateVal) return '—';
    
    try {
      const d = new Date(dateVal);
      if (isNaN(d.getTime())) return '—';

      // FIX: The pg driver reads TIMESTAMP WITHOUT TIMEZONE as local IST time,
      // subtracting 5:30h when converting to UTC. This means the API value
      // is off by -5:30h. Add 5:30h to recover the real UTC, then let
      // toLocaleString convert real UTC → IST (+5:30h again).
      const corrected = new Date(d.getTime() + (5.5 * 60 * 60 * 1000));

      return corrected.toLocaleString('en-IN', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
        timeZone: 'Asia/Kolkata'
      });
    } catch (e) {
      return '—';
    }
  };

  const getLotStatusBadgeClass = (status?: string) => {
    switch (status) {
      case 'Lot In': return 'badge-success';
      case 'Lot Out': return 'badge-warning';
      case 'Lot Not Received': return 'badge-error';
      default: return 'badge-info';
    }
  };

  const loadQueueContext = useCallback(
    async (enquiryId: number, enquiryItemId: number) => {
      setContextLoading(true);
      try {
        const ctx = await rateCalculatorQueueService.getCalculatorContext(
          enquiryId,
          enquiryItemId,
        );

        setQueueMode(true);
        setQueueCompanyLabel(ctx.companyName || ctx.customerName || null);

        const fid = ctx.selectedItem.fabricId;
        const fabRow =
          fid != null
            ? (ctx.allowedFabrics ?? []).find((f) => Number(f.fabricId) === Number(fid))
            : undefined;
        setContextFabricName(fabRow?.fabricName ?? null);
        setSelectedFabricId(fid != null ? Number(fid) : null);

        const qc: ColorMaster[] = ctx.allowedColors.map((c) => ({
          colorMasterId: c.colorMasterId,
          colorName: c.colorName,
          colorCode: c.colorCode ?? undefined,
          isActive: c.isActive !== false,
        }));
        
        const qm: MlrMaster[] = ctx.mlrs.map((m) => ({
          id: m.id,
          mlrCode: m.mlrCode,
          mlrName: m.mlrName,
          colorMasterId: m.colorMasterId,
          version: m.version,
          isActive: m.isActive !== false,
        }));
        setQueueMlrs(qm);

        // Capture routes from enquiry item
        setContextProcessRouteIds(ctx.selectedItem.processRouteIds || []);
        setContextFinishRouteIds(ctx.selectedItem.finishRouteIds || []);

        const preferred = ctx.selectedItem.colorId ?? null;
        
        // Filter colors to only the particular one selected if it exists in allowedColors
        const filteredQc = (preferred != null) 
          ? qc.filter(c => Number(c.colorMasterId) === Number(preferred))
          : qc;
          
        setQueueColors(filteredQc.length > 0 ? filteredQc : qc);
        skipClearOnCustomerChangeRef.current = true;
        suppressCascadeRef.current = true;
        if (ctx.customerMasterId != null) {
          setCustomerId(String(ctx.customerMasterId));
        } else {
          setCustomerId('');
          addToast(
            'warning',
            ctx.warnings[0] ?? 'No customer linked to this enquiry.',
          );
        }

        const pickColor = (filteredQc.length > 0) 
          ? Number(filteredQc[0].colorMasterId)
          : (qc[0]?.colorMasterId ?? null);

        setSelectedColorId(pickColor);
        setSelectedMlrId(null);
        setLineRateSaved(false);

        try {
          const saved = await enquiryService.getSavedMlr(enquiryId, enquiryItemId);
          const hasRecipe =
            saved &&
            (Array.isArray(saved.recipe)
              ? saved.recipe.length > 0
              : saved.recipe != null);
          if (hasRecipe) {
            setLineRateSaved(true);
            if (saved!.mlrId) {
              setSelectedMlrId(Number(saved!.mlrId));
            }
            if (Array.isArray(saved!.recipe) && saved!.recipe.length) {
              setStages(saved!.recipe as StageData[]);
              setHasCalculated(true);
            }
          }
        } catch {
          setLineRateSaved(false);
        }

        for (const w of ctx.warnings) {
          addToast('warning', w);
        }
        setMlrHistoryMasterLocked(false);
        setMlrHistoryLockedMlrCode(null);
        setCalculatorSection('form');
      } catch (err: unknown) {
        const failKey = `${enquiryId}:${enquiryItemId}`;
        lastLoadedContextKeyRef.current = failKey;
        addToast(
          'error',
          getApiErrorMessage(err, 'Failed to load calculator context'),
        );
        if (!embedded) {
          setQueueMode(false);
          setCalculatorSection('queue');
          setPendingQueueRow(null);
          setSearchParams({}, { replace: true });
        }
      } finally {
        setContextLoading(false);
      }
    },
    [addToast, setSearchParams, embedded],
  );

  /* Deep link: /rate-calculator?enquiryId=&enquiryItemId= */
  useEffect(() => {
    if (!enquiryIdParam || !enquiryItemIdParam) {
      lastLoadedContextKeyRef.current = '';
      return;
    }
    const key = `${enquiryIdParam}:${enquiryItemIdParam}`;
    if (lastLoadedContextKeyRef.current === key) {
      return;
    }
    lastLoadedContextKeyRef.current = key;
    void loadQueueContext(Number(enquiryIdParam), Number(enquiryItemIdParam));
  }, [enquiryIdParam, enquiryItemIdParam, loadQueueContext]);

  useEffect(() => {
    if (!enquiryItemIdParam) {
      setLineLockInfo({ locked: false, message: null });
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const info = await labCardService.getLineLock(Number(enquiryItemIdParam));
        if (!cancelled) setLineLockInfo({ locked: info.locked, message: info.message });
      } catch {
        if (!cancelled) setLineLockInfo({ locked: false, message: null });
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enquiryItemIdParam, queueRows.length]);

  useEffect(() => {
    if (!enquiryIdParam || !enquiryItemIdParam || !selectedMlrId) {
      if (!selectedMlrId) setLineRateSaved(false);
      return;
    }
    let cancelled = false;
    void (async () => {
      try {
        const saved = await enquiryService.getSavedMlr(
          Number(enquiryIdParam),
          Number(enquiryItemIdParam),
        );
        if (cancelled) return;
        const ok =
          saved &&
          Number(saved.mlrId) === Number(selectedMlrId) &&
          (Array.isArray(saved.recipe) ? saved.recipe.length > 0 : saved.recipe != null);
        setLineRateSaved(!!ok);
      } catch {
        if (!cancelled) setLineRateSaved(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedMlrId, enquiryIdParam, enquiryItemIdParam]);

  /** Load MLR edit snapshot from MLR History (deep link). */
  useEffect(() => {
    if (!editMlrHistoryIdParam || !canRead) return;
    const id = Number(editMlrHistoryIdParam);
    if (Number.isNaN(id)) return;
    const key = `hist-${id}`;
    if (mlrHistoryHydratedRef.current === key) return;
    let cancelled = false;
    void (async () => {
      try {
        const row = await mlrRecipeHistoryService.getById(id);
        if (cancelled) return;
        mlrHistoryHydratedRef.current = key;
        skipClearOnCustomerChangeRef.current = true;
        suppressCascadeRef.current = true;
        setCustomerId(String(row.customerId));
        setSelectedFabricId(row.fabricId ?? null);
        setSelectedColorId(row.colorMasterId);
        setSelectedMlrId(row.mlrId);
        setStages(Array.isArray(row.recipe) ? (row.recipe as StageData[]) : []);
        setHasCalculated(true);
        setCalculatorSection('form');
        setQueueMode(false);
        setMlrHistoryMasterLocked(true);
        let lockedCode =
          typeof row.mlrCode === 'string' && row.mlrCode.trim() !== ''
            ? row.mlrCode.trim()
            : null;
        if (!lockedCode && row.mlrId) {
          try {
            const master = await mlrService.getById(row.mlrId);
            lockedCode = master?.mlrCode?.trim() || null;
          } catch {
            /* keep null */
          }
        }
        setMlrHistoryLockedMlrCode(lockedCode);
        addToast('success', 'Loaded master recipe from MLR History — review and Save as Master Recipe to update.');
        setSearchParams(
          (prev) => {
            const next = new URLSearchParams(prev);
            next.delete('editMlrHistoryId');
            return next;
          },
          { replace: true },
        );
      } catch {
        if (!cancelled) addToast('error', 'Failed to load MLR history record');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [editMlrHistoryIdParam, canRead, addToast, setSearchParams]);

  const fetchQueueList = useCallback(async () => {
    if (!canRead || calculatorSection !== 'queue') return;
    setQueueListLoading(true);
    try {
      const data = await rateCalculatorQueueService.list({
        skip: queuePage * QUEUE_PAGE_SIZE,
        limit: QUEUE_PAGE_SIZE,
        search: queueSearchApplied || undefined,
        lotStatus: lotStatusFilter || undefined,
        itemStatus: queueItemStatusFilter,
        sortOrder: 'DESC',
      });
      setQueueRows(data.rows);
      setQueueTotal(data.total);
    } catch (e: unknown) {
      addToast('error', e instanceof Error ? e.message : 'Failed to load queue');
    } finally {
      setQueueListLoading(false);
    }
  }, [
    canRead,
    calculatorSection,
    queuePage,
    queueSearchApplied,
    lotStatusFilter,
    queueItemStatusFilter,
    addToast,
  ]);

  useEffect(() => {
    void fetchQueueList();
  }, [fetchQueueList]);

  const applyQueueSearch = () => {
    setQueuePage(0);
    setQueueSearchApplied(queueSearchInput.trim());
  };

  const handleBackToQueue = () => {
    lastLoadedContextKeyRef.current = '';
    setSearchParams({}, { replace: true });
    setCalculatorSection('queue');
    setPendingQueueRow(null);
    setMlrHistoryMasterLocked(false);
    setMlrHistoryLockedMlrCode(null);
    setQueueMode(false);
    setQueueColors([]);
    setQueueMlrs([]);
    setQueueCompanyLabel(null);
    setContextFabricName(null);
    setSelectedFabricId(null);
    setCustomerId('');
    setSelectedColorId(null);
    setSelectedMlrId(null);
    setStages([]);
    setHasCalculated(false);
  };

  const openStandaloneCalculator = () => {
    lastLoadedContextKeyRef.current = '';
    setSearchParams({}, { replace: true });
    setCalculatorSection('form');
    setPendingQueueRow(null);
    setMlrHistoryMasterLocked(false);
    setMlrHistoryLockedMlrCode(null);
    setQueueMode(false);
    setQueueColors([]);
    setQueueMlrs([]);
    setQueueCompanyLabel(null);
    setContextFabricName(null);
    setSelectedFabricId(null);
  };

  const handleProceedFromEnquiryDetail = () => {
    if (!pendingQueueRow) return;
    lastLoadedContextKeyRef.current = '';
    setSearchParams(
      {
        enquiryId: String(pendingQueueRow.enquiryId),
        enquiryItemId: String(pendingQueueRow.enquiryItemId),
      },
      { replace: true },
    );
    setPendingQueueRow(null);
    setCalculatorSection('form');
  };

  const handleGenerateLabCard = async () => {
    if (creatingLabCard) return;
    if (lineLockInfo.locked) {
      addToast('warning', lineLockInfo.message ?? LAB_CARD_LOCK_MESSAGE);
      return;
    }
    if (!enquiryIdParam || !enquiryItemIdParam) {
      addToast('warning', 'Open an enquiry line from the queue to generate a Lab Card');
      return;
    }
    if (!selectedMlrId) {
      addToast('error', 'Select an MLR and calculate rates first');
      return;
    }
    if (!hasCalculated) {
      addToast('error', 'Run Calculate before saving or generating a Lab Card');
      return;
    }
    if (!lineRateSaved) {
      addToast('error', 'Click Save as Master Recipe before generating a Lab Card');
      return;
    }

    const eid = Number(enquiryIdParam);
    const iid = Number(enquiryItemIdParam);
    const workflowMatch = location.pathname.match(/\/enquiry\/(\d+)\/items\/(\d+)/);

    setCreatingLabCard(true);
    try {
      const saved = await enquiryService.getSavedMlr(eid, iid);
      if (
        !saved ||
        !(Array.isArray(saved.recipe) ? saved.recipe.length > 0 : saved.recipe != null)
      ) {
        addToast('error', 'Save as Master Recipe before generating a Lab Card');
        return;
      }

      const card = await labCardService.createFromContext({
        enquiryId: eid,
        enquiryItemId: iid,
        mlrId: Number(selectedMlrId),
      });
      addToast('success', `Lab Card ${card.labCardNo} created`);

      if (workflowMatch) {
        navigate(`/enquiry/${eid}/items/${iid}?stage=lab-card`, { replace: true });
        return;
      }

      navigate(
        `/lab-cards?enquiryId=${eid}&enquiryItemId=${iid}&open=${card.id ?? ''}`,
        { replace: true },
      );
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to create lab card'));
    } finally {
      setCreatingLabCard(false);
    }
  };

  const patchQueueItemWorkflowStatus = async (
    enquiryId: number,
    enquiryItemId: number,
    nextStatus: number,
  ) => {
    try {
      await enquiryService.patchItemStatus(enquiryId, enquiryItemId, {
        status: nextStatus,
      });
      addToast('success', 'Line status updated');
      void fetchQueueList();
    } catch (err: unknown) {
      addToast('error', getApiErrorMessage(err, 'Failed to update status'));
      void fetchQueueList();
    }
  };



  const syncToChemicalUsage = async (mlrId: number, currentStages: any[]) => {
    try {
      // 1. Get existing usages for this MLR to delete them (simplest way to sync)
      const existingUsages = await chemicalUsageService.getAll({ where: { mlrId } });
      const deletePromises = existingUsages.map(u => chemicalUsageService.delete(u.usageId!));
      await Promise.all(deletePromises);

      // 2. Create new usages
      const createPromises: Promise<any>[] = [];
      for (const stage of currentStages) {
        if (!stage.stageId) continue;
        for (const item of stage.items) {
          if (!item.itemId) continue;
          const payload: any = {
            mlrId,
            stageId: stage.stageId,
            percentage: item.percentage === '' ? 0 : Number(item.percentage),
            quantity: item.quantity === '' ? 0 : Number(item.quantity),
            remarks: item.remarks || '',
          };
          if (item.type === 'chemical') payload.chemicalId = item.itemId;
          else payload.dyeId = item.itemId;
          
          createPromises.push(chemicalUsageService.create(payload));
        }
      }
      await Promise.all(createPromises);
    } catch (err) {
      console.error('Failed to sync to chemical usage:', err);
      addToast('error', 'Failed to update Master Recipe (Chemical Usage)');
    }
  };

  const handleCreateMlrDirectly = async () => {
    if (!selectedColorId) {
      addToast('error', 'Please select a color first');
      return;
    }

    setIsCreatingMlr(true);
    try {
      const color = colors.find(c => c.colorMasterId === Number(selectedColorId));
      const payload = {
        mlrName: `MLR for ${color?.colorName || 'Color'}`,
        colorMasterId: Number(selectedColorId),
        isActive: true,
      };

      const newMlr = await mlrService.create(payload);

      // Refresh MLRs pool
      const updatedMlrs = await mlrService.getAll();
      setMlrs(updatedMlrs);
      if (queueMode) {
        setQueueMlrs(updatedMlrs);
      }

      // Select the new MLR
      setSelectedMlrId(newMlr.id!);
      lastMlrLoadedForUsagesRef.current = null;

      // Immediately show the editor with no stages
      setStages([]);
      setHasCalculated(false);
      
      addToast('success', `Created MLR: ${newMlr.mlrCode}. You can now add stages.`);
    } catch (err: any) {
      addToast('error', err.message || 'Failed to create MLR');
    } finally {
      setIsCreatingMlr(false);
    }
  };

  const getNextMlrCode = () => {
    if (!selectedColorId) return '—';
    const colorMlrs = mlrsPool.filter(m => Number(m.colorMasterId) === Number(selectedColorId));
    if (colorMlrs.length === 0) return 'MLR10001';
    
    const codes = colorMlrs
      .map(m => m.mlrCode)
      .filter((c): c is string => !!c && (c.startsWith('MLR') || c.startsWith('RC')))
      .map(c => {
        const numPart = parseInt(c.replace('MLR', '').replace('RC', ''), 10);
        return isNaN(numPart) ? 0 : numPart;
      });
      
    if (codes.length === 0) return 'MLR10001';
    const max = Math.max(...codes);
    return `MLR${max + 1}`;
  };

  const mlrsPool = queueMode ? queueMlrs : mlrs;

  const lastMlrLoadedForUsagesRef = useRef<number | null>(null);
  useEffect(() => {
    if (!selectedMlrId || chemicals.length === 0 || dyes.length === 0) {
      if (!selectedMlrId) lastMlrLoadedForUsagesRef.current = null;
      return;
    }
    if (lastMlrLoadedForUsagesRef.current === selectedMlrId) return;
    lastMlrLoadedForUsagesRef.current = selectedMlrId;
    let cancelled = false;
    void (async () => {
      try {
        const usages = await chemicalUsageService.getAll({
          where: { mlrId: selectedMlrId },
          include: [{ relation: 'processStage' }],
        });
        if (cancelled) return;
        if (usages.length > 0) {
          const built = buildStagesFromChemicalUsages(usages as UsageRow[], chemicals, dyes);
          setStages(built);
        } else {
          setStages([]);
        }
        setHasCalculated(false);
      } catch {
        if (!cancelled) addToast('error', 'Could not load chemical usages for this MLR');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [selectedMlrId, chemicals, dyes, addToast]);

  const patchQueueRowLotStatus = async (
    enquiryId: number,
    enquiryItemId: number,
    lotStatus: string,
  ) => {
    try {
      await enquiryService.patchItemLotStatus(enquiryId, enquiryItemId, {
        lotStatus,
      });
      addToast('success', 'Lot status updated');
      void fetchQueueList();
    } catch (err: unknown) {
      addToast(
        'error',
        err instanceof Error ? err.message : 'Failed to update lot status',
      );
      void fetchQueueList();
    }
  };

  /* load master data */
  useEffect(() => {
    customerService.getAll().then(data => setCustomers(data.filter(x => x.isActive !== false))).catch(() => { });
    colorService.getAll().then(data => setColors(data.filter(x => x.isActive !== false))).catch(() => { });
    fabricService.getAll().then(data => setFabrics(data.filter(x => x.isActive !== false))).catch(() => { });
    mlrService.getAll().then(data => setMlrs(data.filter(x => x.isActive !== false))).catch(() => { });

    // Fetch newly required masters for dynamic editing
    chemicalService.getAll({ order: ['chemicalName ASC'], include: [{ relation: 'brand' }] }).then(data => setChemicals(data.filter(x => x.isActive !== false))).catch(() => { });
    dyeService.getAll({ order: ['dyeName ASC'], include: [{ relation: 'brand' }] }).then(data => setDyes(data.filter(x => x.isActive !== false))).catch(() => { });
    processStageService.getAll().then(data => setAllProcessStages(data.filter(x => x.isActive !== false))).catch(() => { });
    processRouteService.getAll().then(setProcessRoutes).catch(() => { });
    finishRouteService.getAll().then(setFinishRoutes).catch(() => { });
  }, []);

  /* Customer / fabric selection clears dependent picks (standalone mode). */
  useEffect(() => {
    if (skipClearOnCustomerChangeRef.current) {
      skipClearOnCustomerChangeRef.current = false;
      return;
    }
    if (!customerId) {
      setSelectedFabricId(null);
      setSelectedColorId(null);
      setSelectedMlrId(null);
    }
  }, [customerId]);

  useEffect(() => {
    if (queueMode) return;
    if (suppressCascadeRef.current) {
      suppressCascadeRef.current = false;
      return;
    }
    setSelectedColorId(null);
    setSelectedMlrId(null);
    setStages([]);
    setHasCalculated(false);
  }, [selectedFabricId, queueMode]);
  
  /* Auto-select MLR only when exactly one matches the selected color */
  useEffect(() => {
    const pool = queueMode ? queueMlrs : mlrs;
    if (!selectedColorId) {
      setSelectedMlrId(null);
      return;
    }
    const filteredMlrs = pool.filter(
      (m) => Number(m.colorMasterId) === Number(selectedColorId),
    );
    if (filteredMlrs.length === 1) {
      setSelectedMlrId(filteredMlrs[0].id ?? null);
    } else {
      setSelectedMlrId(null);
    }
  }, [selectedColorId, mlrs, queueMlrs, queueMode]);

  const colorsForPicker = useMemo(() => {
    if (queueMode && queueColors.length > 0) return queueColors;
    if (!queueMode && selectedFabricId) return colors;
    if (!queueMode) return [];
    return colors;
  }, [queueMode, queueColors, colors, selectedFabricId]);

  const handleCalculate = async () => {
    if (!customerId) {
      addToast('error', 'Please select a customer');
      return;
    }
    if (!queueMode && !selectedFabricId) {
      addToast('error', 'Please select a fabric');
      return;
    }
    if (!selectedMlrId) {
      addToast('error', 'Please select an MLR number');
      return;
    }

    setCalculating(true);

    try {
      const payload: any = {
        customer_id: Number(customerId),
        mlr_id: selectedMlrId
      };

      const data = await rateCalculatorService.calculate(payload as Parameters<typeof rateCalculatorService.calculate>[0]);

      // Map response to editable local stages
      const mappedStages: StageData[] = data.stages.map((stage: any, sIdx: number) => ({
        id: `stage_${sIdx}_${Date.now()}`,
        stageId: stage.stage_id,
        stageName: stage.stage_name,
        collapsed: false,
        items: stage.items.map((item: any, iIdx: number) => {
          let itemId = 0;
          if (item.item_type === 'chemical') {
            const c = chemicals.find(ch => ch.chemicalName === item.item_name);
            if (c) itemId = c.chemicalId || 0;
          } else {
            const d = dyes.find(dy => dy.dyeName === item.item_name);
            if (d) itemId = d.dyeId || 0;
          }

          return {
            id: `item_${sIdx}_${iIdx}_${Date.now()}`,
            type: item.item_type as 'chemical' | 'dye',
            itemId,
            itemName: item.item_name,
            percentage: item.percentage,
            quantity: item.quantity,
            rate: item.rate
          };
        })
      }));

      setStages(mappedStages);
      setHasCalculated(true);
      addToast('success', 'Rate calculated. You can now tweak the recipe.');
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Calculation failed');
    } finally {
      setCalculating(false);
    }
  };

  /* ═══ Dynamic Stage Operations ═══ */

  const handleAddStage = () => {
    setStages(prev => [...prev, {
      id: `new_stage_${Date.now()}`,
      stageName: 'New Stage',
      items: [],
      collapsed: false
    }]);
  };

  const handleRemoveStage = (id: string) => {
    if (!confirm('Remove this entire stage?')) return;
    setStages(prev => prev.filter(s => s.id !== id));
  };

  const getMlrCode = () => {
    if (!selectedMlrId) return 'N/A';
    const mlr = mlrsPool.find(m => m.id === selectedMlrId);
    return mlr?.mlrCode || '—';
  };

  /** Readonly MLR line (MLR History edit only — RecipeEditor uses getMlrCode). */
  const getMlrMasterDisplayLocked = () => {
    if (mlrHistoryLockedMlrCode) return mlrHistoryLockedMlrCode;
    if (!selectedMlrId) return '—';
    const m = mlrsPool.find((x) => Number(x.id) === Number(selectedMlrId));
    if (m?.mlrCode?.trim()) return m.mlrCode.trim();
    return `MLR #${selectedMlrId}`;
  };

  const getCustomerName = () => {
    return customers.find(c => c.customerId === Number(customerId))?.customerName || 'N/A';
  }
  const getColorName = () => {
    if (!selectedColorId) return 'N/A';
    const fromPicker = colorsForPicker.find((c) => c.colorMasterId === selectedColorId);
    if (fromPicker) return fromPicker.colorName;
    return colors.find((c) => c.colorMasterId === selectedColorId)?.colorName || 'N/A';
  }

  /* ═══ Real-Time Derived Calculations ═══ */
  const computedStages = useMemo(() => {
    return stages.map(stage => {
      let stageChemCost = 0;
      let stageDyeCost = 0;

      const itemsWithAmount = stage.items.map(item => {
        const qty = Number(item.quantity) || 0;
        const rate = Number(item.rate) || 0;
        const amount = qty * rate;

        if (item.type === 'chemical') stageChemCost += amount;
        else stageDyeCost += amount;

        return { ...item, amount };
      });

      return {
        ...stage,
        items: itemsWithAmount,
        stageChemicalCost: stageChemCost,
        stageDyeCost: stageDyeCost,
        stageTotal: stageChemCost + stageDyeCost
      };
    });
  }, [stages]);

  const totalChemicalCost = computedStages.reduce((sum, s) => sum + s.stageChemicalCost, 0);
  const totalDyeCost = computedStages.reduce((sum, s) => sum + s.stageDyeCost, 0);
  const totalProcessRouteCost = useMemo(
    () =>
      contextProcessRouteIds.reduce((sum, id) => {
        const r = processRoutes.find((x) => Number(x.routeId) === Number(id));
        return sum + Number(r?.rate ?? 0);
      }, 0),
    [contextProcessRouteIds, processRoutes],
  );
  const totalFinishRouteCost = useMemo(
    () =>
      contextFinishRouteIds.reduce((sum, id) => {
        const r = finishRoutes.find((x) => Number(x.routeId) === Number(id));
        return sum + Number(r?.rate ?? 0);
      }, 0),
    [contextFinishRouteIds, finishRoutes],
  );
  const grandTotal =
    totalChemicalCost + totalDyeCost + totalProcessRouteCost + totalFinishRouteCost;

  const getFabricName = () => {
    if (!selectedFabricId) return 'N/A';
    return fabrics.find((f) => Number(f.fabricId) === Number(selectedFabricId))?.fabricName || 'N/A';
  };

  const breakdownFromStages = (st: StageData[]) =>
    st.map((s) => {
      let chem = 0;
      let dye = 0;
      s.items.forEach((i) => {
        const a = Number(i.quantity || 0) * Number(i.rate || 0);
        if (i.type === 'chemical') chem += a;
        else dye += a;
      });
      return { stage: s.stageName, cost: chem + dye };
    });

  const handleSaveAsMasterRecipe = async (
    passedStages?: StageData[],
    totals?: { grandTotal: number },
  ) => {
    if (lineLockInfo.locked) {
      addToast('warning', lineLockInfo.message ?? LAB_CARD_LOCK_MESSAGE);
      return;
    }
    if (!customerId) {
      addToast('error', 'Select a customer');
      return;
    }
    if (!queueMode && !selectedFabricId) {
      addToast('error', 'Select a fabric');
      return;
    }
    if (!selectedColorId || !selectedMlrId) {
      addToast('error', 'Select color and MLR');
      return;
    }
    const targetStages = passedStages || stages;
    if (targetStages.length === 0) {
      addToast('error', 'No recipe stages to save');
      return;
    }
    const costBreakdown = passedStages
      ? breakdownFromStages(passedStages)
      : computedStages.map((s) => ({ stage: s.stageName, cost: s.stageTotal }));
    const totalCost = totals?.grandTotal ?? grandTotal;

    setSavingRecipe(true);
    try {
      await syncToChemicalUsage(selectedMlrId, targetStages);
      await mlrRecipeHistoryService.create({
        customerId: Number(customerId),
        fabricId: selectedFabricId ?? undefined,
        colorMasterId: selectedColorId,
        mlrId: selectedMlrId,
        companyName: getCustomerName(),
        fabricName: getFabricName(),
        colorName: getColorName(),
        mlrCode: getMlrCode(),
        recipe: targetStages as unknown[],
        costBreakdown,
        totalCost,
      });
      if (enquiryIdParam && enquiryItemIdParam) {
        await enquiryService.putSavedMlr(Number(enquiryIdParam), Number(enquiryItemIdParam), {
          customerId: Number(customerId),
          mlrId: selectedMlrId,
          recipe: targetStages as unknown[],
          costBreakdown,
          totalCost,
          processRouteIds: contextProcessRouteIds,
          finishRouteIds: contextFinishRouteIds,
        });
      }
      setLineRateSaved(true);
      addToast('success', 'Saved as Master Recipe (chemical usage updated)');
      lastMlrLoadedForUsagesRef.current = selectedMlrId;
      if (showMlrHistory) void refreshMlrHistoryList();
    } catch {
      addToast('error', 'Failed to save master recipe');
    } finally {
      setSavingRecipe(false);
    }
  };

  const refreshMlrHistoryList = useCallback(async () => {
    if (!customerId || !selectedFabricId || !selectedColorId) {
      setMlrHistoryRows([]);
      return;
    }
    setMlrHistoryLoading(true);
    try {
      const rows = await mlrRecipeHistoryService.getAll({
        where: {
          and: [
            { customerId: Number(customerId) },
            { fabricId: selectedFabricId },
            { colorMasterId: selectedColorId },
          ],
        },
        order: ['createdAt DESC'],
        limit: 120,
      });
      setMlrHistoryRows(rows);
    } catch {
      addToast('error', 'Failed to load MLR history');
      setMlrHistoryRows([]);
    } finally {
      setMlrHistoryLoading(false);
    }
  }, [customerId, selectedFabricId, selectedColorId, addToast]);

  const openMlrHistoryModal = () => {
    if (!customerId || !selectedFabricId || !selectedColorId) {
      addToast('warning', 'Select customer, fabric, and color to open MLR History');
      return;
    }
    setShowMlrHistory(true);
    void refreshMlrHistoryList();
  };

  const filteredMlrHistoryRows = useMemo(() => {
    const q = mlrHistorySearch.trim().toLowerCase();
    if (!q) return mlrHistoryRows;
    return mlrHistoryRows.filter(
      (r) =>
        (r.mlrCode && r.mlrCode.toLowerCase().includes(q)) ||
        (r.createdBy && String(r.createdBy).toLowerCase().includes(q)),
    );
  }, [mlrHistoryRows, mlrHistorySearch]);

  const editMlrHistoryRecord = (id?: number) => {
    if (!id) return;
    setShowMlrHistory(false);
    setPreviewingMlrHistory(null);
    setSearchParams({ editMlrHistoryId: String(id) }, { replace: true });
  };

  const formatExportNumber = (num: number) => num.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });

  const exportToExcel = () => {
    try {
      const wsData: any[][] = [];

      const branding = getCompanyBranding();
      const headerRows = companyExcelHeaderRows(branding).map((row) =>
        row.length === 1 ? [...row, '', '', '', '', ''] : row,
      );
      wsData.push(...headerRows);
      wsData.push(["Master Recipe — Rate Calculation", "", "", "", "", ""]);
      wsData.push(["Customer:", getCustomerName(), "", "Color:", getColorName(), "MLR No:", getMlrCode()]);
      wsData.push([]);

      wsData.push(["Stage Name", "Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"]);

      computedStages.forEach((stage, sIdx) => {
        if (stage.items.length === 0) return;

        wsData.push([`${sIdx + 1}. ${stage.stageName}`]);

        stage.items.forEach((item) => {
          wsData.push([
            "",
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            Number(item.quantity || 0),
            Number(item.rate || 0),
            Number(item.amount || 0),
          ]);
        });

        wsData.push(["", "", "", "", "Stage Total", Number(stage.stageTotal || 0)]);
        wsData.push([]);
      });

      wsData.push(["", "", "", "", "Chemical Total", Number(totalChemicalCost || 0)]);
      wsData.push(["", "", "", "", "Dye Total", Number(totalDyeCost || 0)]);
      wsData.push(["", "", "", "", "Process Routes", Number(totalProcessRouteCost || 0)]);
      wsData.push(["", "", "", "", "Finish Routes", Number(totalFinishRouteCost || 0)]);
      wsData.push(["", "", "", "", "Grand Total", Number(grandTotal || 0)]);

      const ws = XLSX.utils.aoa_to_sheet(wsData);

      // Column Widths
      ws['!cols'] = [
        { wch: 25 }, // Stage Name
        { wch: 15 }, // Type
        { wch: 30 }, // Item Name
        { wch: 15 }, // Qty
        { wch: 15 }, // Rate
        { wch: 20 }  // Amount
      ];

      // Merges
      ws['!merges'] = [
        { s: { r: 0, c: 0 }, e: { r: 0, c: 5 } }, // Ganapathy Process
        { s: { r: 1, c: 0 }, e: { r: 1, c: 5 } }, // Address
        { s: { r: 2, c: 0 }, e: { r: 2, c: 5 } }, // Email
        { s: { r: 4, c: 0 }, e: { r: 4, c: 5 } }, // Rate Calculation Recipe
      ];

      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, "Recipe");
      XLSX.writeFile(wb, `Rate_Calculation_${getColorName()}.xlsx`);
      addToast('success', 'Exported to Excel successfully!');
    } catch (err) {
      addToast('error', 'Failed to export to Excel');
    }
  };

  const exportToPdf = () => {
    void exportToPdfWithData({
      customerId: Number(customerId),
      colorMasterId: selectedColorId!,
      mlrId: selectedMlrId!,
      fabricName: getFabricName(),
      createdAt: new Date().toISOString(),
      computedStages,
      totalChemicalCost,
      totalDyeCost,
      totalProcessRouteCost,
      totalFinishRouteCost,
      grandTotal,
    });
  };

  const exportToPdfWithData = async (data: {
    customerId: number;
    colorMasterId: number;
    mlrId: number;
    fabricName?: string;
    createdAt?: string;
    computedStages: any[];
    totalChemicalCost: number;
    totalDyeCost: number;
    totalProcessRouteCost: number;
    totalFinishRouteCost: number;
    grandTotal: number;
  }) => {
    try {
      const doc = new jsPDF();
      const pageWidth = doc.internal.pageSize.width;

      const custName = customers.find(c => c.customerId === data.customerId)?.customerName || 'N/A';
      const colName = colors.find(c => c.colorMasterId === data.colorMasterId)?.colorName || 'N/A';
      const mlrCode =
        (mlrsPool.find((m) => m.id === data.mlrId) ?? mlrs.find((m) => m.id === data.mlrId))
          ?.mlrCode || '—';

      const branding = getCompanyBranding();
      const headerEndY = await drawCompanyPdfHeader(doc, branding);

      doc.setFontSize(12);
      doc.setFont("helvetica", "bold");
      doc.text("Master Recipe — Rate Calculation", 14, headerEndY + 2);

      doc.setFontSize(10);
      doc.setFont("helvetica", "normal");
      doc.text(`Customer: ${custName}`, 14, headerEndY + 9);
      doc.text(`Fabric: ${data.fabricName || '—'}`, 14, headerEndY + 14);
      doc.text(`Color: ${colName}`, 14, headerEndY + 19);
      doc.text(`MLR No: ${mlrCode}`, 14, headerEndY + 24);
      doc.text(`Date: ${formatDateTime(data.createdAt)}`, pageWidth - 60, headerEndY + 9);

      const tableColumn = ["Stage / Type", "Item Name", "Quantity (KG)", "Rate (Rs)", "Amount (Rs)"];
      const tableRows: any[][] = [];

      data.computedStages.forEach((stage, sIdx) => {
        if (stage.items.length === 0) return;

        tableRows.push([
          { 
            content: `${sIdx + 1}. ${stage.stageName}`, 
            colSpan: 5, 
            styles: { fillColor: [241, 245, 249], fontStyle: 'bold', halign: 'left' } 
          }
        ]);

        stage.items.forEach((item: any) => {
          tableRows.push([
            item.type.charAt(0).toUpperCase() + item.type.slice(1),
            item.itemName || "—",
            formatExportNumber(Number(item.quantity || 0)),
            formatExportNumber(Number(item.rate || 0)),
            formatExportNumber(item.amount || (Number(item.quantity || 0) * Number(item.rate || 0)))
          ]);
        });

        tableRows.push([
          { content: `${stage.stageName} Total`, colSpan: 4, styles: { halign: 'right', fontStyle: 'bold' } },
          { content: formatExportNumber(stage.stageTotal || 0), styles: { halign: 'right', fontStyle: 'bold' } }
        ]);
      });

      tableRows.push([
        { content: 'Chemical Total', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(data.totalChemicalCost || 0), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Dye Total', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(data.totalDyeCost || 0), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Process Routes', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(data.totalProcessRouteCost || 0), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Finish Routes', colSpan: 4, styles: { halign: 'right' } },
        { content: formatExportNumber(data.totalFinishRouteCost || 0), styles: { halign: 'right' } }
      ]);
      tableRows.push([
        { content: 'Grand Total Cost', colSpan: 4, styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } },
        { content: formatExportNumber(data.grandTotal || 0), styles: { halign: 'right', fontStyle: 'bold', fillColor: [254, 243, 199], textColor: [146, 64, 14] } }
      ]);

      autoTable(doc, {
        head: [tableColumn],
        body: tableRows,
        startY: headerEndY + 32,
        theme: 'grid',
        styles: { fontSize: 9, cellPadding: 4 },
        headStyles: { fillColor: [15, 23, 42], textColor: [255, 255, 255] },
        columnStyles: {
          2: { halign: 'right' },
          3: { halign: 'right' },
          4: { halign: 'right' }
        }
      });

      const finalY = (doc as any).lastAutoTable?.finalY || 60;
      doc.setFontSize(8);
      doc.setTextColor(150);
      doc.text(`Generated (IST): ${new Date().toLocaleString('en-GB', { timeZone: 'Asia/Kolkata', hour12: true })}`, 14, finalY + 10);

      doc.save(`Master_Recipe_${mlrCode.replace(/[^\w.-]+/g, '_') || data.mlrId}.pdf`);
      addToast('success', 'Exported to PDF successfully!');
    } catch (err) {
      console.error(err);
      addToast('error', 'Failed to export to PDF');
    }
  };


  const queueTotalPages = Math.max(1, Math.ceil(queueTotal / QUEUE_PAGE_SIZE));

  const enquiryStatusSelectOptions = Object.keys(ENQUIRY_STATUS).map((v) => ({
    value: v,
    label: ENQUIRY_STATUS[Number(v) as keyof typeof ENQUIRY_STATUS],
  }));

  return (
    <>
      {!embedded ? (
      <Header
        breadcrumbs={[
          { label: 'Calculator' },
          { label: 'Rate Calculator', active: true },
        ]}
        searchPlaceholder="Company, enquiry ID, color, fabric…"
        onSearch={(q) => {
          setQueueSearchApplied(q);
          setQueuePage(0);
        }}
        actions={
          calculatorSection === 'queue' ? (
            <span className="badge badge-processing" style={{ padding: '8px 14px', fontSize: '12px' }}>
              <Calculator size={14} /> {queueTotal} lines
            </span>
          ) : undefined
        }
      />
      ) : null}
      <div className={embedded ? 'workflow-embedded-module' : 'page-content'}>
        {!embedded && calculatorSection === 'queue' && canRead ? (
          <>
            <div className="table-header" style={{ marginBottom: 16, flexWrap: 'wrap', gap: 12 }}>
              <div>
                <h3 style={{ fontSize: '18px', fontWeight: 700, margin: 0 }}>Rate Calculator queue</h3>
                <span style={{ fontSize: '12px', color: 'var(--color-text-muted)' }}>
                  Manage and calculate rates for incoming enquiries
                </span>
              </div>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', alignItems: 'center', marginLeft: 'auto' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={openStandaloneCalculator}
                  style={{ display: 'flex', alignItems: 'center', gap: 6 }}
                >
                  <Calculator size={14} /> Standalone
                </button>
                <div style={{ width: 180 }}>
                  <Select
                    value={lotStatusFilter}
                    onValueChange={(v) => {
                      setQueuePage(0);
                      setLotStatusFilter(v);
                    }}
                    placeholder="All lot statuses"
                    options={LOT_STATUS_FILTER_OPTIONS}
                  />
                </div>
                {QUEUE_ITEM_STATUS_TABS.map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    className={`btn ${queueItemStatusFilter === tab.value ? 'btn-primary' : 'btn-secondary'}`}
                    onClick={() => {
                      setQueuePage(0);
                      setQueueItemStatusFilter(tab.value);
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: pendingQueueRow
                  ? 'minmax(0, 1fr) minmax(280px, min(440px, 42vw))'
                  : '1fr',
                gap: 16,
                alignItems: 'stretch',
              }}
            >
              <div className="card" style={{ padding: 0, overflow: 'hidden', minWidth: 0 }}>
              {queueListLoading ? (
                <div style={{ padding: 48 }}>
                  <LoadingSpinner />
                </div>
              ) : (
                <>
                  <div style={{ overflowX: 'auto' }}>
                    <table className="data-table">
                      <thead>
                        <tr>
                          <th>Item</th>
                          <th>Company</th>
                          <th>Status</th>
                          <th>Qty</th>
                          <th>Lot status</th>
                          <th>Fabric</th>
                          <th>Color</th>
                          <th>Lab Card</th>
                          <th>Assigned</th>
                          <th>Updated At</th>
                          <th>Created At</th>
                        </tr>
                      </thead>
                      <tbody>
                        {queueRows.length === 0 ? (
                          <tr>
                            <td
                              colSpan={11}
                              style={{ textAlign: 'center', padding: 48, color: '#64748b' }}
                            >
                              No queue lines. Forward an enquiry to rate calculation to see rows
                              here.
                            </td>
                          </tr>
                        ) : (
                          queueRows.map((r) => (
                            <tr
                              key={`${r.enquiryId}-${r.enquiryItemId}`}
                              className="table-row-clickable"
                              style={{
                                cursor: 'pointer',
                                transition: 'background-color 0.15s ease',
                                backgroundColor:
                                  pendingQueueRow?.enquiryId === r.enquiryId &&
                                  pendingQueueRow?.enquiryItemId === r.enquiryItemId
                                    ? 'rgba(14, 165, 233, 0.07)'
                                    : undefined,
                              }}
                              onClick={() => {
                                setPendingQueueRow((prev) =>
                                  prev?.enquiryId === r.enquiryId &&
                                  prev?.enquiryItemId === r.enquiryItemId
                                    ? null
                                    : r,
                                );
                              }}
                            >
                              <td style={{ fontWeight: 700, color: '#1e293b' }}>
                                ENQ{10000 + r.enquiryId}-{r.lineNo ?? '—'}
                              </td>
                              <td style={{ maxWidth: 220 }}>
                                <div
                                  style={{
                                    fontWeight: 600,
                                    color: 'var(--color-primary)',
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                  }}
                                >
                                  <Building2 size={12} />
                                  {r.companyName || '—'}
                                </div>
                              </td>
                              <td onClick={(e) => e.stopPropagation()}>
                                <Select
                                  value={
                                    r.itemStatus != null ? String(r.itemStatus) : ''
                                  }
                                  onValueChange={(v) =>
                                    patchQueueItemWorkflowStatus(
                                      r.enquiryId,
                                      r.enquiryItemId,
                                      Number(v),
                                    )
                                  }
                                  disabled={!canChangeEnquiryStatus}
                                  placeholder="Status"
                                  className="min-w-[200px]"
                                  options={enquiryStatusSelectOptions}
                                />
                              </td>
                              <td>{r.quantity != null ? r.quantity : '—'}</td>
                              <td onClick={(e) => e.stopPropagation()}>
                                <Select
                                  value={r.lotStatus || 'Lot Not Received'}
                                  onValueChange={(v) =>
                                    patchQueueRowLotStatus(r.enquiryId, r.enquiryItemId, v)
                                  }
                                  disabled={!canUpdateEnquiry}
                                  placeholder="Lot"
                                  className={`lot-status-select ${getLotStatusBadgeClass(r.lotStatus || 'Lot Not Received')}`}
                                  options={LOT_STATUS_ROW_OPTIONS}
                                />
                              </td>
                              <td>
                                <span
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    fontSize: 13,
                                  }}
                                >
                                  <Layers size={12} className="text-slate-400" />
                                  {r.fabricName || '—'}
                                </span>
                              </td>
                              <td>
                                <span
                                  style={{
                                    display: 'flex',
                                    alignItems: 'center',
                                    gap: 6,
                                    fontSize: 13,
                                  }}
                                >
                                  <Palette size={12} className="text-slate-400" />
                                  {r.colorName || '—'}
                                </span>
                              </td>
                              <td>
                                {r.labCardStatus ? (
                                  <span className={`badge ${labCardStatusBadgeClass(r.labCardStatus)}`}>
                                    {r.labCardStatus}
                                  </span>
                                ) : (
                                  '—'
                                )}
                              </td>
                              <td style={{ fontSize: 13 }}>{r.assigneeName || '—'}</td>
                              <td style={{ fontSize: 13 }}>{formatDateTime(r.rowUpdatedAt ?? undefined)}</td>
                              <td style={{ fontSize: 13 }}>{formatDateTime(r.rowCreatedAt ?? undefined)}</td>
                            </tr>
                          ))
                        )}
                      </tbody>
                    </table>
                  </div>
                  {queueTotal > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '12px 16px',
                        borderTop: '1px solid var(--color-border)',
                        flexWrap: 'wrap',
                        gap: 8,
                      }}
                    >
                      <span style={{ fontSize: 13, color: '#64748b' }}>
                        Page {queuePage + 1} of {queueTotalPages}
                      </span>
                      <div style={{ display: 'flex', gap: 8 }}>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={queuePage <= 0}
                          onClick={() => setQueuePage((p) => Math.max(0, p - 1))}
                        >
                          <ChevronLeft size={16} /> Prev
                        </button>
                        <button
                          type="button"
                          className="btn btn-secondary"
                          disabled={queuePage + 1 >= queueTotalPages}
                          onClick={() =>
                            setQueuePage((p) =>
                              p + 1 >= queueTotalPages ? p : p + 1,
                            )
                          }
                        >
                          Next <ChevronRight size={16} />
                        </button>
                      </div>
                    </div>
                  )}
                </>
              )}
              </div>

              {pendingQueueRow && (
                <RateCalculatorEnquiryDetail
                  enquiryId={pendingQueueRow.enquiryId}
                  highlightEnquiryItemId={pendingQueueRow.enquiryItemId}
                  queueLineHint={pendingQueueRow}
                  onBack={() => setPendingQueueRow(null)}
                  onProceedToCalculator={handleProceedFromEnquiryDetail}
                />
              )}
            </div>
          </>
        ) : embedded && !enquiryIdParam ? (
          <LoadingSpinner />
        ) : (
          <>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginBottom: '12px' }}>
              {!embedded ? (
              <button
                type="button"
                className="btn btn-secondary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}
                onClick={queueMode ? handleBackToQueue : () => {
                  setCalculatorSection('queue');
                  lastLoadedContextKeyRef.current = '';
                  setSearchParams({}, { replace: true });
                  setPendingQueueRow(null);
                  setMlrHistoryMasterLocked(false);
                  setMlrHistoryLockedMlrCode(null);
                }}
              >
                <ArrowLeft size={16} /> Back to queue
              </button>
              ) : null}

              {queueMode && (queueCompanyLabel || contextLoading) && (
                <div
                  style={{
                    padding: '8px 16px',
                    background: 'linear-gradient(135deg, #ecfdf5 0%, #f0fdfa 100%)',
                    border: '1px solid #a7f3d0',
                    borderRadius: '8px',
                    fontSize: 13,
                    fontWeight: 600,
                    color: '#065f46',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}
                >
                  <Layers size={14} />
                  {contextLoading
                    ? 'Loading enquiry context…'
                    : `Opened from queue · ${queueCompanyLabel ?? 'Enquiry'} · ${contextFabricName ? `${contextFabricName} · ` : ''}${getColorName()}`}
                </div>
              )}

              {lineLockInfo.locked ? (
                <div
                  style={{
                    padding: '8px 16px',
                    background: '#fef2f2',
                    border: '1px solid #fecaca',
                    borderRadius: 8,
                    fontSize: 13,
                    color: '#991b1b',
                    flex: 1,
                  }}
                >
                  {lineLockInfo.message ?? LAB_CARD_LOCK_MESSAGE}
                </div>
              ) : null}
            </div>
            <div className="page-grid-wide" style={{ gridTemplateColumns: '1fr 300px' }}>
          {/* ═══ LEFT: Parameters + Stages ═══ */}
          <div>
            {/* Calculation Parameters */}
            <div className="rc-params-card">
              <div className="rc-params-header">
                <div className="rc-params-title" style={{ color: '#1e293b', fontWeight: 800 }}>
                  <BarChart3 size={20} />
                  Calculation Parameters
                </div>
                <span style={{ fontSize: '11px', color: '#94a3b8', textTransform: 'uppercase', letterSpacing: '1px', fontWeight: 800 }}>Recipe Config</span>
              </div>

              {mlrHistoryMasterLocked && enquiryIdParam && enquiryItemIdParam && (
                <div
                  style={{
                    padding: '10px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    fontSize: 13,
                    color: '#475569',
                    background: '#f8fafc',
                  }}
                >
                  <span style={{ fontWeight: 700, color: '#64748b' }}>Related enquiry (read-only): </span>
                  ENQ{10000 + Number(enquiryIdParam)} · Line item #{enquiryItemIdParam}
                </div>
              )}
              {mlrHistoryMasterLocked && (!enquiryIdParam || !enquiryItemIdParam) && (
                <div
                  style={{
                    padding: '10px 16px',
                    borderBottom: '1px solid #f1f5f9',
                    fontSize: 12,
                    color: '#64748b',
                    background: '#fffbeb',
                  }}
                >
                  MLR History edit: customer, fabric, color, and MLR are fixed — adjust quantities, rates, and stages only.
                </div>
              )}

              <div className="rc-params-grid" style={{ padding: '16px', display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr)) minmax(140px, 180px)', gap: '12px', alignItems: 'end' }}>
                {mlrHistoryMasterLocked ? (
                  <>
                    <ReadonlyFormValue label="Customer" value={getCustomerName()} icon={<Users size={12} />} />
                    <ReadonlyFormValue label="Fabric" value={getFabricName()} icon={<Layers size={12} />} />
                    <ReadonlyFormValue label="Color" value={getColorName()} icon={<Palette size={12} />} />
                    <ReadonlyFormValue label="MLR" value={getMlrMasterDisplayLocked()} icon={<FlaskConical size={12} />} />
                    <button
                      type="button"
                      className="rc-calculate-btn"
                      onClick={() => void handleCalculate()}
                      disabled={calculating || !canCalculate}
                      style={{
                        marginTop: 0,
                        height: '46px',
                        fontSize: '14px',
                        fontWeight: 800,
                        letterSpacing: '0.5px',
                        textTransform: 'uppercase',
                      }}
                    >
                      {calculating ? (
                        '...'
                      ) : (
                        <>
                          <Calculator size={20} />
                          CALCULATE
                        </>
                      )}
                    </button>
                  </>
                ) : (
                  <>
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Users size={12} />
                        Customer
                      </label>
                      <Select
                        value={customerId ? String(customerId) : ''}
                        onValueChange={(val) => setCustomerId(String(val))}
                        disabled={queueMode || contextLoading}
                        placeholder="Select Customer"
                        className="bg-[#f8fafc] border-[#e2e8f0] rounded-lg text-[14px] font-semibold"
                        options={customers.map((c) => ({ value: String(c.customerId), label: c.customerName }))}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Layers size={12} />
                        Fabric
                      </label>
                      <Select
                        value={selectedFabricId ? String(selectedFabricId) : ''}
                        onValueChange={(val) => setSelectedFabricId(Number(val))}
                        disabled={queueMode || contextLoading || !customerId}
                        placeholder={customerId ? 'Select fabric' : 'Customer first'}
                        className="bg-[#f8fafc] border-[#e2e8f0] rounded-lg text-[14px] font-semibold"
                        options={fabrics.map((f) => ({
                          value: String(f.fabricId),
                          label: f.fabricName || String(f.fabricId),
                        }))}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <Palette size={12} />
                        Color
                      </label>
                      <Select
                        value={selectedColorId ? String(selectedColorId) : ''}
                        onValueChange={(val) => {
                          setSelectedColorId(Number(val));
                          setSelectedMlrId(null);
                        }}
                        disabled={
                          contextLoading ||
                          (queueMode ? queueColors.length === 0 : !selectedFabricId)
                        }
                        placeholder={queueMode || selectedFabricId ? 'Select color' : 'Select fabric first'}
                        className="bg-[#f8fafc] border-[#e2e8f0] rounded-lg text-[14px] font-semibold"
                        options={colorsForPicker.map((c) => ({
                          value: String(c.colorMasterId),
                          label: c.colorName,
                        }))}
                      />
                    </div>

                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ color: '#94a3b8', fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <FlaskConical size={12} />
                        MLR
                      </label>
                      <Select
                        value={selectedMlrId ? String(selectedMlrId) : ''}
                        onValueChange={(val) => setSelectedMlrId(Number(val))}
                        disabled={!selectedColorId}
                        placeholder={selectedColorId ? 'Select MLR' : 'Select color first'}
                        className="bg-[#f8fafc] border-[#e2e8f0] rounded-lg text-[14px] font-semibold"
                        options={mlrsPool
                          .filter((m) => Number(m.colorMasterId) === Number(selectedColorId))
                          .map((m) => ({ value: String(m.id), label: m.mlrCode }))}
                        footer={
                          <button
                            type="button"
                            className="flex items-center gap-2 w-full px-3 py-2 text-[13px] font-semibold text-teal-600 hover:bg-teal-50/50 transition-colors"
                            onClick={handleCreateMlrDirectly}
                            disabled={isCreatingMlr}
                          >
                            <Plus size={14} />
                            {isCreatingMlr ? 'Creating...' : 'Create New MLR'}
                          </button>
                        }
                      />
                    </div>

                    <button
                      type="button"
                      className="rc-calculate-btn"
                      onClick={() => void handleCalculate()}
                      disabled={calculating || !canCalculate}
                      style={{
                        marginTop: 0,
                        height: '46px',
                        fontSize: '14px',
                        fontWeight: 800,
                        letterSpacing: '0.5px',
                        textTransform: 'uppercase',
                      }}
                    >
                      {calculating ? (
                        '...'
                      ) : (
                        <>
                          <Calculator size={20} />
                          CALCULATE
                        </>
                      )}
                    </button>
                  </>
                )}
              </div>

             
            </div>

            {/* Loading State */}
            {calculating && <LoadingSpinner />}

            {/* New Calculation Results & Spreadsheet */}
            {hasCalculated && (
              <div className="calculation-results" style={{ marginTop: '12px' }}>
                <RecipeEditor
                  stages={stages as any}
                  onChange={(updatedStages) => setStages(updatedStages as any)}
                  chemicals={chemicals}
                  dyes={dyes}
                  allProcessStages={allProcessStages}
                  customerName={getCustomerName()}
                  colorName={getColorName()}
                  mlrCode={getMlrCode()}
                  onSave={(updatedStages, totals) => void handleSaveAsMasterRecipe(updatedStages as StageData[], totals)}
                  onCancel={() => {
                    setStages([]);
                    setHasCalculated(false);
                  }}
                  isSaving={savingRecipe}
                  saveButtonText="Save as Master Recipe"
                  showSummarySideBar={false}
                />
              </div>
            )}

            {/* No result yet message */}
            {!hasCalculated && !calculating && (
              <div className="card" style={{ textAlign: 'center', padding: '60px 24px', color: 'var(--color-text-muted)' }}>
                <Calculator size={48} style={{ margin: '0 auto 16px', opacity: 0.3 }} />
                <p style={{ fontSize: '16px', fontWeight: 600, marginBottom: '8px', color: 'var(--color-text-secondary)' }}>
                  Ready to Calculate
                </p>
                <p style={{ fontSize: '13px' }}>
                  Select customer, fabric, and color, then choose an MLR. Chemical usages load automatically; run Calculate for process rates, then Save as Master Recipe.
                </p>
              </div>
            )}
          </div>


            {/* ═══ RIGHT: Sticky Actions & Summary ═══ */}
            <div style={{ position: 'sticky', top: '80px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              
              {/* Total Recipe Cost Summary */}
              <div className="rc-summary-card" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}>
                <div style={{ background: 'var(--app-primary-surface-gradient)', color: '#fff', padding: '20px', textAlign: 'center', borderBottom: '1px solid rgba(56, 189, 248, 0.2)' }}>
                  <div style={{ textTransform: 'uppercase', fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.8, marginBottom: '4px' }}>
                    Total recipe cost
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800 }}>{formatCurrency(grandTotal)}</div>
                </div>
                
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: '8px', borderBottom: '1px solid #f1f5f9' }}>
                     <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Chemical Cost</span>
                     <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalChemicalCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                     <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Dye Cost</span>
                     <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalDyeCost)}</span>
                  </div>
                  {totalProcessRouteCost > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Process Routes</span>
                      <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalProcessRouteCost)}</span>
                    </div>
                  ) : null}
                  {totalFinishRouteCost > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                      <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Finish Routes</span>
                      <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalFinishRouteCost)}</span>
                    </div>
                  ) : null}
                </div>
              </div>

              {/* Action Buttons */}
              <div className="rc-sidebar-actions" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
                {canSave && (
                  <button
                    className="btn btn-primary btn-full"
                    style={{ background: 'var(--color-success)', borderColor: 'var(--color-success)' }}
                    type="button"
                    onClick={() => void handleSaveAsMasterRecipe()}
                    disabled={savingRecipe || !hasCalculated || stages.length === 0 || lineLockInfo.locked}
                    title={lineLockInfo.locked ? lineLockInfo.message ?? LAB_CARD_LOCK_MESSAGE : undefined}
                  >
                    <Save size={16} /> {savingRecipe ? 'Saving…' : 'Save as Master Recipe'}
                  </button>
                )}
                {canCreateLabCard && queueMode && enquiryIdParam && enquiryItemIdParam && (
                  <>
                    {!lineRateSaved ? (
                      <p
                        style={{
                          fontSize: 11,
                          color: '#b45309',
                          margin: '0 0 8px',
                          lineHeight: 1.4,
                        }}
                      >
                        Run <strong>Calculate</strong>, then <strong>Save as Master Recipe</strong> before
                        generating a Lab Card.
                      </p>
                    ) : null}
                    <button
                      type="button"
                      className="btn btn-secondary btn-full"
                      disabled={
                        creatingLabCard ||
                        lineLockInfo.locked ||
                        !selectedMlrId ||
                        !hasCalculated ||
                        !lineRateSaved
                      }
                      onClick={() => void handleGenerateLabCard()}
                      title={
                        lineLockInfo.locked
                          ? lineLockInfo.message ?? LAB_CARD_LOCK_MESSAGE
                          : !lineRateSaved
                            ? 'Save as Master Recipe first'
                            : 'Create a new Lab Card trial for this enquiry sub ID'
                      }
                    >
                      <ClipboardCheck size={16} /> {creatingLabCard ? 'Creating…' : 'Generate Lab Card'}
                    </button>
                  </>
                )}
                {customerId && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-full"
                    onClick={() => void openMlrHistoryModal()}
                    disabled={!canRead || !selectedFabricId || !selectedColorId}
                  >
                    <History size={16} /> MLR History
                  </button>
                )}
                <button type="button" className="btn btn-secondary btn-full" disabled={!hasCalculated} onClick={() => setShowPreview(true)}>
                  <Eye size={16} /> Preview recipe
                </button>
                <button type="button" className="btn btn-secondary btn-full" disabled={!hasCalculated} onClick={exportToPdf}>
                  <FileText size={16} /> Export to PDF
                </button>
                <button type="button" className="btn btn-success btn-full" disabled={!hasCalculated} onClick={exportToExcel}>
                  <FileSpreadsheet size={16} /> Export to Excel
                </button>
              </div>
            </div>

          </div>
          </>
        )}
      </div>

      <MlrHistoryPreviewModal
        row={previewingMlrHistory}
        onClose={() => setPreviewingMlrHistory(null)}
        addToast={addToast}
      />

      {/* Preview Modal */}
      {showPreview && (
        <div className="modal-overlay" style={{ position: 'fixed', top: 0, left: 0, right: 0, bottom: 0, background: 'rgba(0,0,0,0.5)', zIndex: 1000, display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '24px' }} onClick={() => setShowPreview(false)}>
          <div className="modal-content" style={{ background: '#fff', borderRadius: '8px', width: '100%', maxWidth: '1000px', maxHeight: '90vh', display: 'flex', flexDirection: 'column', boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.1), 0 10px 10px -5px rgba(0, 0, 0, 0.04)' }} onClick={e => e.stopPropagation()}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '16px 24px', borderBottom: '1px solid #e2e8f0' }}>
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}><Eye size={20} color="var(--color-primary)" /> Recipe Preview</h2>
              <button onClick={() => setShowPreview(false)} style={{ background: 'transparent', border: 'none', cursor: 'pointer', display: 'flex', alignItems: 'center', color: '#64748b' }}>
                <X size={24} />
              </button>
            </div>

            <div style={{ overflowY: 'auto', padding: '16px', flex: 1, background: '#f8fafc' }}>
              <RateCalculatorPreview
                customerName={getCustomerName()}
                fabricName={getFabricName()}
                colorName={getColorName()}
                labCode={getMlrCode()}
                computedStages={computedStages}
                totalChemicalCost={totalChemicalCost}
                totalDyeCost={totalDyeCost}
                grandTotal={grandTotal}
              />
            </div>

            <div style={{ padding: '16px 24px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'flex-end', gap: '12px', background: '#fff', borderRadius: '0 0 8px 8px' }}>
              <button className="btn btn-secondary" onClick={() => setShowPreview(false)}>Close</button>
              <button className="btn btn-secondary" onClick={exportToPdf}><FileText size={16} /> Export PDF</button>
              <button className="btn btn-success" onClick={exportToExcel}><FileSpreadsheet size={16} /> Export Excel</button>
            </div>
          </div>
        </div>
      )}

      {/* MLR History Modal */}
      {showMlrHistory && (
        <div
          className="modal-overlay"
          style={{
            position: 'fixed',
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            background: 'rgba(0,0,0,0.5)',
            zIndex: 1000,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '24px',
          }}
          onClick={() => setShowMlrHistory(false)}
        >
          <div
            className="modal-content"
            style={{
              background: '#fff',
              borderRadius: '8px',
              width: '100%',
              maxWidth: '960px',
              maxHeight: '82vh',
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
              <h2 style={{ margin: 0, fontSize: '18px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <History size={20} color="var(--color-primary)" /> MLR History
              </h2>
              <button
                type="button"
                onClick={() => setShowMlrHistory(false)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  color: '#64748b',
                }}
              >
                <X size={24} />
              </button>
            </div>

            <div
              style={{
                padding: '12px 24px',
                borderBottom: '1px solid #f1f5f9',
                background: '#fcfdfe',
                fontSize: '12px',
                color: '#64748b',
                whiteSpace: 'nowrap',
                overflowX: 'auto',
              }}
            >
              <strong>{getCustomerName()}</strong>
              <span style={{ margin: '0 8px', color: '#cbd5e1' }}>|</span>
              {getFabricName()}
              <span style={{ margin: '0 8px', color: '#cbd5e1' }}>|</span>
              {getColorName()}
            </div>

            <div style={{ padding: '16px 24px', borderBottom: '1px solid #f1f5f9', background: '#fcfdfe' }}>
              <div style={{ position: 'relative', maxWidth: '320px' }}>
                <Search
                  size={16}
                  style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    color: '#94a3b8',
                  }}
                />
                <input
                  type="text"
                  placeholder="Filter MLR code or saved by…"
                  value={mlrHistorySearch}
                  onChange={(e) => setMlrHistorySearch(e.target.value)}
                  style={{
                    width: '100%',
                    padding: '8px 12px 8px 36px',
                    fontSize: '14px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    outline: 'none',
                  }}
                />
              </div>
            </div>

            <div style={{ overflow: 'auto', padding: '16px', flex: 1 }}>
              {mlrHistoryLoading ? (
                <div style={{ textAlign: 'center', padding: 40, color: '#64748b' }}>Loading…</div>
              ) : (
                <table className="data-table" style={{ whiteSpace: 'nowrap' }}>
                  <thead>
                    <tr>
                      <th>Saved</th>
                      <th>MLR</th>
                      <th>Total</th>
                      <th>Saved by</th>
                      <th style={{ textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredMlrHistoryRows.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="empty-state">
                          No master recipe snapshots for this customer, fabric, and color.
                        </td>
                      </tr>
                    ) : (
                      filteredMlrHistoryRows.map((row) => (
                        <tr key={row.id ?? `${row.mlrId}-${row.createdAt ?? ''}`}>
                          <td>
                            <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: 13 }}>
                              <Clock size={12} color="var(--color-primary)" />
                              {formatDateTime(row.createdAt)}
                            </div>
                          </td>
                          <td style={{ fontWeight: 700 }}>{row.mlrCode || '—'}</td>
                          <td style={{ fontWeight: 800, color: 'var(--color-success)' }}>
                            {formatCurrency(row.totalCost)}
                          </td>
                          <td>{row.createdBy || '—'}</td>
                          <td style={{ textAlign: 'right' }}>
                            <div className="action-btns" style={{ justifyContent: 'flex-end' }}>
                              <button
                                type="button"
                                className="action-btn"
                                title="Preview"
                                onClick={() => setPreviewingMlrHistory(row)}
                              >
                                <Eye size={16} />
                              </button>
                              <button
                                type="button"
                                className="action-btn"
                                title="Download PDF"
                                onClick={() => exportMlrHistoryRowToPdf(row, addToast)}
                              >
                                <Download size={16} />
                              </button>
                              {(canSave || canUpdate) && (
                                <button
                                  type="button"
                                  className="action-btn"
                                  title="Edit in Rate Calculator"
                                  onClick={() => editMlrHistoryRecord(row.id)}
                                >
                                  <Pencil size={16} />
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
                </table>
              )}
            </div>

            <div
              style={{
                padding: '16px 24px',
                borderTop: '1px solid #e2e8f0',
                display: 'flex',
                justifyContent: 'flex-end',
                background: '#fff',
                borderRadius: '0 0 8px 8px',
              }}
            >
              <button type="button" className="btn btn-secondary" onClick={() => setShowMlrHistory(false)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

    </>
  );
}
