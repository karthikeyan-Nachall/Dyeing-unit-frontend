/**
 * Quotation confirmation workflow (routes, confirmed rate, save quotation).
 * Separated from Rate Calculator — MLR/chemical usage lives only on /rate-calculator.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import RecipeEditor from '../components/RecipeEditor';
import QuotationRecipePreviewModal from '../components/QuotationRecipePreviewModal';
import { Select } from '../components/ui/select';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import {
  customerService,
  colorService,
  mlrService,
  orderService,
  rateCalculatorQueueService,
  enquiryService,
  processRouteService,
  finishRouteService,
  chemicalService,
  dyeService,
  processStageService,
  mlrRecipeHistoryService,
  chemicalUsageService,
} from '../services/api';
import type {
  ColorMaster,
  CustomerMaster,
  FinishRoute,
  MlrMaster,
  Order,
  ProcessRoute,
  ProcessStageMaster,
  ChemicalMaster,
  DyeMaster,
} from '../types/types';
import { formatCurrency, getApiErrorMessage } from '../utils/utils';
import type { StageData as EditorStageData } from '../components/RecipeEditor';
import {
  buildStagesFromChemicalUsages,
  type StageData,
  type UsageRow,
} from '../utils/recipeConstruction';
import {
  ArrowLeft,
  BarChart3,
  Droplets,
  FlaskConical,
  Layers,
  Save,
  Users,
  ArrowRightCircle,
} from 'lucide-react';

const ORDER_INCLUDE = [
  { relation: 'customer' },
  { relation: 'mlrMaster', scope: { include: [{ relation: 'colorMaster' }] } },
] as const;

function routeRateKey(kind: 'process' | 'finish', routeId: number): string {
  return `${kind}:${Number(routeId)}`;
}

function buildRouteRateInitial(
  proc: number[],
  fin: number[],
  processRoutesMaster: ProcessRoute[],
  finishRoutesMaster: FinishRoute[],
  persisted?: Array<{ kind?: string; routeId?: number; confirmedRate?: number | null }>,
): Record<string, string> {
  const persMap = new Map<string, number | null | undefined>();
  for (const row of persisted ?? []) {
    const k = routeRateKey((row.kind === 'finish' ? 'finish' : 'process') as 'process' | 'finish', Number(row.routeId));
    persMap.set(k, row.confirmedRate);
  }
  const out: Record<string, string> = {};
  for (const rid of proc) {
    const k = routeRateKey('process', rid);
    const master = processRoutesMaster.find((x) => Number(x.routeId) === Number(rid));
    const p = persMap.get(k);
    out[k] =
      p != null && String(p).trim() !== '' && !Number.isNaN(Number(p))
        ? String(p)
        : master?.rate != null && !Number.isNaN(Number(master.rate))
          ? String(master.rate)
          : '';
  }
  for (const rid of fin) {
    const k = routeRateKey('finish', rid);
    const master = finishRoutesMaster.find((x) => Number(x.routeId) === Number(rid));
    const p = persMap.get(k);
    out[k] =
      p != null && String(p).trim() !== '' && !Number.isNaN(Number(p))
        ? String(p)
        : master?.rate != null && !Number.isNaN(Number(master.rate))
          ? String(master.rate)
          : '';
  }
  return out;
}



export default function QuotationWorkflow({
  embedded = false,
  onGoToConvertOrder,
  enquiryId: enquiryIdProp,
  enquiryItemId: enquiryItemIdProp,
  quotationOrderId: quotationOrderIdProp,
  forceNewVersionOnSave = false,
  onSaved,
}: {
  embedded?: boolean;
  onGoToConvertOrder?: () => void;
  enquiryId?: number;
  enquiryItemId?: number;
  quotationOrderId?: number;
  forceNewVersionOnSave?: boolean;
  onSaved?: () => void;
} = {}) {
  const { addToast } = useToast();
  const { hasPermission } = useAuth();
  const canRead = hasPermission('Orders', 'read');
  const canUpdateOrders = hasPermission('Orders', 'update');

  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const enquiryIdParam =
    enquiryIdProp != null ? String(enquiryIdProp) : searchParams.get('enquiryId');
  const enquiryItemIdParam =
    enquiryItemIdProp != null ? String(enquiryItemIdProp) : searchParams.get('enquiryItemId');
  const quotationOrderIdParam =
    quotationOrderIdProp != null
      ? String(quotationOrderIdProp)
      : searchParams.get('quotationOrderId');

  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [queueMlrs, setQueueMlrs] = useState<MlrMaster[]>([]);
  const [queueColors, setQueueColors] = useState<ColorMaster[]>([]);
  const [chemicals, setChemicals] = useState<ChemicalMaster[]>([]);
  const [dyes, setDyes] = useState<DyeMaster[]>([]);
  const [allProcessStages, setAllProcessStages] = useState<ProcessStageMaster[]>([]);
  const [processRoutesMaster, setProcessRoutesMaster] = useState<ProcessRoute[]>([]);
  const [finishRoutesMaster, setFinishRoutesMaster] = useState<FinishRoute[]>([]);

  const [contextLoading, setContextLoading] = useState(true);
  const [queueCompanyLabel, setQueueCompanyLabel] = useState<string | null>(null);
  const [contextFabricName, setContextFabricName] = useState<string | null>(null);
  const [customerId, setCustomerId] = useState('');
  const [selectedColorId, setSelectedColorId] = useState<number | null>(null);
  const [selectedMlrId, setSelectedMlrId] = useState<number | null>(null);
  const [stages, setStages] = useState<StageData[]>([]);
  const [hasCalculated, setHasCalculated] = useState(false);

  const [routeIds, setRouteIds] = useState<{ process: number[]; finish: number[] }>({
    process: [],
    finish: [],
  });
  const [contextFabricId, setContextFabricId] = useState<number | null>(null);
  const [routeConfirmedByKey, setRouteConfirmedByKey] = useState<Record<string, string>>({});
  const [enquiryItemStatus, setEnquiryItemStatus] = useState<number | null>(null);
  const routeIdsRef = useRef(routeIds);
  useEffect(() => {
    routeIdsRef.current = routeIds;
  }, [routeIds]);

  const [workflowQuotationOrderId, setWorkflowQuotationOrderId] = useState<number | null>(null);
  const [confirmedRateWorkflow, setConfirmedRateWorkflow] = useState('');
  const [linkedLabCardId, setLinkedLabCardId] = useState<number | null>(null);
  const [recipeQuotationPreview, setRecipeQuotationPreview] = useState<Order | null>(null);
  const [saving, setSaving] = useState(false);

  const hydrateKeyRef = useRef('');

  const loadMlrSnapshot = useCallback(
    async (mlrId: number) => {
      if (!enquiryIdParam || !enquiryItemIdParam || !customerId || !selectedColorId) {
        return;
      }
      const cid = Number(customerId);
      const col = Number(selectedColorId);
      const fab = contextFabricId;
      try {
        const hist = await mlrRecipeHistoryService.getAll({
          where: { customerId: cid, colorMasterId: col, mlrId },
          order: ['createdAt DESC'],
          limit: 80,
        });
        const pick = hist.find(
          (h) => fab == null || h.fabricId == null || Number(h.fabricId) === Number(fab),
        );
        if (pick?.recipe && Array.isArray(pick.recipe) && pick.recipe.length) {
          setStages(pick.recipe as StageData[]);
          setHasCalculated(true);
          setSelectedMlrId(mlrId);
          setRouteConfirmedByKey(
            buildRouteRateInitial(
              routeIdsRef.current.process,
              routeIdsRef.current.finish,
              processRoutesMaster,
              finishRoutesMaster,
              undefined,
            ),
          );
          return;
        }

        const saved = await enquiryService.getSavedMlr(Number(enquiryIdParam), Number(enquiryItemIdParam));
        if (saved && Number(saved.mlrId) === Number(mlrId) && Array.isArray(saved.recipe) && saved.recipe.length) {
          const p = (saved.processRouteIds as number[]) ?? [];
          const f = (saved.finishRouteIds as number[]) ?? [];
          setStages(saved.recipe as StageData[]);
          setHasCalculated(true);
          setSelectedMlrId(mlrId);
          setRouteIds({ process: p, finish: f });
          setRouteConfirmedByKey(
            buildRouteRateInitial(p, f, processRoutesMaster, finishRoutesMaster, undefined),
          );
          return;
        }

        const usages = await chemicalUsageService.getAll({
          where: { mlrId },
          include: [{ relation: 'processStage' }],
        });
        if (usages.length > 0) {
          const built = buildStagesFromChemicalUsages(usages as UsageRow[], chemicals, dyes);
          setStages(built);
          setHasCalculated(true);
          setSelectedMlrId(mlrId);
          setRouteConfirmedByKey(
            buildRouteRateInitial(
              routeIds.process,
              routeIds.finish,
              processRoutesMaster,
              finishRoutesMaster,
              undefined,
            ),
          );
          return;
        }

        addToast(
          'warning',
          'No master recipe snapshot found for this MLR. Falling back to default Chemical Usage.',
        );
      } catch (e: unknown) {
        addToast('error', e instanceof Error ? e.message : 'Failed to load MLR data');
      }
    },
    [
      enquiryIdParam,
      enquiryItemIdParam,
      customerId,
      selectedColorId,
      contextFabricId,
      processRoutesMaster,
      finishRoutesMaster,
      chemicals,
      dyes,
      routeIds,
      addToast,
    ],
  );

  useEffect(() => {
    customerService.getAll().then((d) => setCustomers(d.filter((x) => x.isActive !== false))).catch(() => {});
    colorService.getAll().then((d) => setColors(d.filter((x) => x.isActive !== false))).catch(() => {});
    processRouteService.getAll().then(setProcessRoutesMaster).catch(() => {});
    finishRouteService.getAll().then(setFinishRoutesMaster).catch(() => {});
    chemicalService
      .getAll({ order: ['chemicalName ASC'], include: [{ relation: 'brand' }] })
      .then((d) => setChemicals(d.filter((x) => x.isActive !== false)))
      .catch(() => {});
    dyeService
      .getAll({ order: ['dyeName ASC'], include: [{ relation: 'brand' }] })
      .then((d) => setDyes(d.filter((x) => x.isActive !== false)))
      .catch(() => {});
    processStageService.getAll().then((d) => setAllProcessStages(d.filter((x) => x.isActive !== false))).catch(() => {});
  }, []);

  const loadQueueContext = useCallback(
    async (enquiryId: number, enquiryItemId: number) => {
      setContextLoading(true);
      try {
        const ctx = await rateCalculatorQueueService.getCalculatorContext(enquiryId, enquiryItemId);
        setEnquiryItemStatus(ctx.selectedItem.status ?? null);
        setQueueCompanyLabel(ctx.companyName || ctx.customerName || null);

        const fid = ctx.selectedItem.fabricId;
        const fabRow =
          fid != null ? (ctx.allowedFabrics ?? []).find((f) => Number(f.fabricId) === Number(fid)) : undefined;
        setContextFabricName(fabRow?.fabricName ?? null);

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

        const preferred = ctx.selectedItem.colorId ?? null;
        const filteredQc = preferred != null ? qc.filter((c) => Number(c.colorMasterId) === Number(preferred)) : qc;
        setQueueColors(filteredQc.length > 0 ? filteredQc : qc);

        if (ctx.customerMasterId != null) {
          setCustomerId(String(ctx.customerMasterId));
        } else {
          setCustomerId('');
          addToast('warning', ctx.warnings[0] ?? 'No customer linked to this enquiry.');
        }

        const pickColor =
          filteredQc.length > 0 ? Number(filteredQc[0].colorMasterId) : qc[0]?.colorMasterId ?? null;
        setSelectedColorId(pickColor);

        const fabricIdForFilter =
          ctx.selectedItem.fabricId != null
            ? Number(ctx.selectedItem.fabricId)
            : ctx.enquiry.fabricId != null
              ? Number(ctx.enquiry.fabricId)
              : null;
        setContextFabricId(fabricIdForFilter);

        setRouteIds({
          process: ctx.selectedItem.processRouteIds ?? [],
          finish: ctx.selectedItem.finishRouteIds ?? [],
        });

        let mergedMlrs: MlrMaster[] = [...qm];
        if (ctx.customerMasterId != null && pickColor != null) {
          try {
            const hist = await mlrRecipeHistoryService.getAll({
              where: {
                customerId: ctx.customerMasterId,
                colorMasterId: Number(pickColor),
              },
              order: ['createdAt DESC'],
              limit: 500,
            });
            const map = new Map<number, MlrMaster>();
            for (const h of hist) {
              if (
                fabricIdForFilter != null &&
                h.fabricId != null &&
                Number(h.fabricId) !== Number(fabricIdForFilter)
              ) {
                continue;
              }
              if (!map.has(h.mlrId)) {
                map.set(h.mlrId, {
                  id: h.mlrId,
                  mlrCode: h.mlrCode || `MLR${h.mlrId}`,
                  mlrName: h.mlrName || h.mlrCode || `MLR ${h.mlrId}`,
                  colorMasterId: h.colorMasterId,
                  isActive: true,
                });
              }
            }
            if (map.size > 0) {
              mergedMlrs = Array.from(map.values());
            }
          } catch {
            mergedMlrs = qm;
          }
        }
        for (const m of qm) {
          if (!mergedMlrs.some((x) => Number(x.id) === Number(m.id))) {
            mergedMlrs.push(m);
          }
        }
        setQueueMlrs(mergedMlrs);

        setSelectedMlrId(null);
        setStages([]);
        setHasCalculated(false);
        setRouteConfirmedByKey({});

        for (const w of ctx.warnings) addToast('warning', w);
      } catch (err: unknown) {
        hydrateKeyRef.current = '';
        addToast('error', err instanceof Error ? err.message : 'Failed to load enquiry context');
      } finally {
        setContextLoading(false);
      }
    },
    [addToast],
  );

  useEffect(() => {
    if (!enquiryIdParam || !enquiryItemIdParam) {
      addToast('error', 'Missing enquiry parameters');
      setContextLoading(false);
      return;
    }
    void loadQueueContext(Number(enquiryIdParam), Number(enquiryItemIdParam));
  }, [enquiryIdParam, enquiryItemIdParam, loadQueueContext, addToast]);

  useEffect(() => {
    if (!enquiryIdParam || !enquiryItemIdParam || contextLoading) return;

    const qOidRaw = quotationOrderIdParam ? Number(quotationOrderIdParam) : null;
    const qOid = qOidRaw != null && !Number.isNaN(qOidRaw) ? qOidRaw : null;
    const key = `${enquiryIdParam}:${enquiryItemIdParam}:${qOid ?? ''}`;
    if (hydrateKeyRef.current === key) return;

    let cancelled = false;
    void (async () => {
      try {
        let activeOrder: Order | null = null;
        if (qOid != null) {
          activeOrder = await orderService.getById(qOid, { include: [...ORDER_INCLUDE] });
        } else {
          const history = await orderService.getAll({
            where: { enquiryItemId: Number(enquiryItemIdParam) },
            order: ['quotationVersion DESC', 'createdAt DESC'],
            limit: 1,
          });
          if (history.length > 0) {
            activeOrder = await orderService.getById(history[0].id!, { include: [...ORDER_INCLUDE] });
          }
        }

        if (activeOrder && !cancelled) {
          setWorkflowQuotationOrderId(activeOrder.id!);
          const procOrd = Array.isArray(activeOrder.processRouteIds)
            ? (activeOrder.processRouteIds as number[]).map(Number)
            : (routeIds.process ?? []);
          const finOrd = Array.isArray(activeOrder.finishRouteIds)
            ? (activeOrder.finishRouteIds as number[]).map(Number)
            : (routeIds.finish ?? []);

          setRouteIds({ process: procOrd, finish: finOrd });

          if (activeOrder.mlrId) {
            setSelectedMlrId(activeOrder.mlrId);
            // Ensure it's in pool
            if (!queueMlrs.some((m) => Number(m.id) === Number(activeOrder.mlrId))) {
              try {
                const one = await mlrService.getById(activeOrder.mlrId);
                setQueueMlrs((prev) => [...prev, one]);
              } catch {
                /* ignore */
              }
            }
          }

          setStages(Array.isArray(activeOrder.recipe) ? (activeOrder.recipe as StageData[]) : []);
          setHasCalculated(true);

          const conf = activeOrder.confirmedRate ?? activeOrder.calculatedRate ?? activeOrder.totalCost;
          setConfirmedRateWorkflow(conf != null ? String(conf) : '');
          setLinkedLabCardId(activeOrder.labCardId ?? null);
          setRouteConfirmedByKey(
            buildRouteRateInitial(
              procOrd,
              finOrd,
              processRoutesMaster,
              finishRoutesMaster,
              activeOrder.quotationRouteConfirmedRates,
            ),
          );
        } else {
          setWorkflowQuotationOrderId(null);
          setConfirmedRateWorkflow('');
          setRouteConfirmedByKey(
            buildRouteRateInitial(routeIds.process, routeIds.finish, processRoutesMaster, finishRoutesMaster, undefined),
          );
        }

        hydrateKeyRef.current = key;
      } catch (e: unknown) {
        if (!cancelled) addToast('error', e instanceof Error ? e.message : 'Failed to load quotation data');
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [
    enquiryIdParam,
    enquiryItemIdParam,
    quotationOrderIdParam,
    contextLoading,
    queueMlrs,
    processRoutesMaster,
    finishRoutesMaster,
    addToast,
  ]);

  useEffect(() => {
    if (!processRoutesMaster.length && !finishRoutesMaster.length) return;
    const proc = routeIds.process;
    const fin = routeIds.finish;
    if (!proc.length && !fin.length) return;
    setRouteConfirmedByKey((prev) => {
      const next = {...prev};
      let changed = false;
      for (const rid of proc) {
        const k = routeRateKey('process', rid);
        if (next[k] === undefined) {
          const master = processRoutesMaster.find((x) => Number(x.routeId) === Number(rid));
          next[k] = master?.rate != null && !Number.isNaN(Number(master.rate)) ? String(master.rate) : '';
          changed = true;
        }
      }
      for (const rid of fin) {
        const k = routeRateKey('finish', rid);
        if (next[k] === undefined) {
          const master = finishRoutesMaster.find((x) => Number(x.routeId) === Number(rid));
          next[k] = master?.rate != null && !Number.isNaN(Number(master.rate)) ? String(master.rate) : '';
          changed = true;
        }
      }
      return changed ? next : prev;
    });
  }, [routeIds, processRoutesMaster, finishRoutesMaster]);

  const computedStages = useMemo(() => {
    return stages.map((stage) => {
      let stageChemCost = 0;
      let stageDyeCost = 0;
      const itemsWithAmount = stage.items.map((item) => {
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
        stageTotal: stageChemCost + stageDyeCost,
      };
    });
  }, [stages]);

  const totalChemicalCost = computedStages.reduce((sum, s) => sum + (s.stageChemicalCost || 0), 0);
  const totalDyeCost = computedStages.reduce((sum, s) => sum + (s.stageDyeCost || 0), 0);
  const recipeTotal = totalChemicalCost + totalDyeCost;

  const hasRouteRows = routeIds.process.length + routeIds.finish.length > 0;
  const sumRouteConfirmed = useMemo(() => {
    let s = 0;
    for (const rid of routeIds.process) {
      const v = Number(routeConfirmedByKey[routeRateKey('process', rid)]);
      if (!Number.isNaN(v)) s += v;
    }
    for (const rid of routeIds.finish) {
      const v = Number(routeConfirmedByKey[routeRateKey('finish', rid)]);
      if (!Number.isNaN(v)) s += v;
    }
    return s;
  }, [routeIds, routeConfirmedByKey]);

  const grandTotal = recipeTotal + sumRouteConfirmed;

  const getCustomerName = () =>
    customers.find((c) => c.customerId === Number(customerId))?.customerName || 'N/A';
  const getColorName = () => {
    if (!selectedColorId) return 'N/A';
    const fromPicker = queueColors.find((c) => c.colorMasterId === selectedColorId);
    return fromPicker?.colorName ?? colors.find((c) => c.colorMasterId === selectedColorId)?.colorName ?? 'N/A';
  };
  const getMlrCode = () => queueMlrs.find((m) => m.id === selectedMlrId)?.mlrCode ?? '—';

  const handleSaveQuotation = async () => {
    if (!customerId || !selectedMlrId || !enquiryIdParam || !enquiryItemIdParam || !hasCalculated) {
      addToast('error', 'Missing quotation context');
      return;
    }
    const qRates = [
      ...routeIds.process.map((rid) => ({
        kind: 'process',
        routeId: rid,
        confirmedRate: Number(routeConfirmedByKey[routeRateKey('process', rid)]) || 0,
      })),
      ...routeIds.finish.map((rid) => ({
        kind: 'finish',
        routeId: rid,
        confirmedRate: Number(routeConfirmedByKey[routeRateKey('finish', rid)]) || 0,
      })),
    ];
    const confirmed = hasRouteRows ? sumRouteConfirmed : Number(confirmedRateWorkflow);
    if (Number.isNaN(confirmed)) {
      addToast('error', 'Enter a valid confirmed rate');
      return;
    }
    setSaving(true);
    try {
      const calculatedRate = grandTotal;
      const payload = {
        customerId: Number(customerId),
        colorMasterIds: selectedColorId ? [selectedColorId] : [],
        mlrId: selectedMlrId,
        totalCost: calculatedRate,
        calculatedRate,
        confirmedRate: confirmed,
        costBreakdown: computedStages.map((s) => ({ stage: s.stageName, cost: s.stageTotal })),
        recipe: stages,
        enquiryId: Number(enquiryIdParam),
        enquiryItemId: Number(enquiryItemIdParam),
        processRouteIds: routeIds.process.length ? routeIds.process : undefined,
        finishRouteIds: routeIds.finish.length ? routeIds.finish : undefined,
        quotationRouteConfirmedRates: qRates,
        labCardId: linkedLabCardId ?? undefined,
      };

      let orderId: number;
      if (workflowQuotationOrderId != null) {
        const updated = await orderService.patchQuotationFields(workflowQuotationOrderId, {
          confirmedRate: confirmed,
          quotationRouteConfirmedRates: qRates,
          mlrId: selectedMlrId,
          recipe: stages as unknown[],
          costBreakdown: payload.costBreakdown as unknown[],
          totalCost: calculatedRate,
          calculatedRate,
          colorMasterIds: selectedColorId ? [selectedColorId] : [],
          processRouteIds: routeIds.process.length ? routeIds.process : undefined,
          finishRouteIds: routeIds.finish.length ? routeIds.finish : undefined,
          forceNewVersion: forceNewVersionOnSave || undefined,
        });
        orderId = updated.id!;
        if (updated.id !== workflowQuotationOrderId) {
          setWorkflowQuotationOrderId(updated.id!);
          addToast('info', 'A new quotation version was created.');
        }
      } else {
        const created = await orderService.createQuotation(payload);
        orderId = created.id!;
        setWorkflowQuotationOrderId(orderId);
      }

      const full = await orderService.getById(orderId, { include: [...ORDER_INCLUDE] });
      setRecipeQuotationPreview(full);
      setEnquiryItemStatus((prev) => (prev != null && prev >= 6 ? prev : 6));
      addToast('success', 'Quotation saved');
      onSaved?.();
    } catch (e: unknown) {
      addToast('error', getApiErrorMessage(e, 'Failed to save quotation'));
    } finally {
      setSaving(false);
    }
  };

  if (!canRead) {
    return (
      <div className="page-content center-flex">
        <p>You do not have permission to open this workflow.</p>
        <Link to="/quotation-queue">Back to quotation queue</Link>
      </div>
    );
  }

  return (
    <>
      {!embedded ? (
      <Header
        breadcrumbs={[
          { label: 'Orders' },
          { label: 'Quotation queue' },
          { label: 'Quotation workflow', active: true },
        ]}
        showSearch={false}
      />
      ) : null}
      <div className={embedded ? 'workflow-embedded-module' : 'page-content'}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 16 }}>
          {!embedded ? (
          <Link to="/quotation-queue" className="btn btn-secondary" style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
            <ArrowLeft size={16} /> Back to queue
          </Link>
          ) : null}
          {queueCompanyLabel && (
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
                gap: 8,
              }}
            >
              <Layers size={14} />
              {contextLoading
                ? 'Loading…'
                : `Quotation · ${queueCompanyLabel} · ${contextFabricName ? `${contextFabricName} · ` : ''}${getColorName()} · ${getMlrCode()}`}
            </div>
          )}
        </div>

        {contextLoading ? (
          <LoadingSpinner />
        ) : (
          <div className="page-grid-wide" style={{ gridTemplateColumns: '1fr 300px' }}>
            <div>
              <div className="rc-params-card">
                <div className="rc-params-header">
                  <div className="rc-params-title" style={{ color: '#1e293b', fontWeight: 800 }}>
                    <BarChart3 size={20} />
                    Quotation parameters
                  </div>
                  <span
                    style={{
                      fontSize: '11px',
                      color: '#94a3b8',
                      textTransform: 'uppercase',
                      letterSpacing: '1px',
                      fontWeight: 800,
                    }}
                  >
                    Customer &amp; color from enquiry · MLR from saved recipes (filtered)
                  </span>
                </div>
                <div
                  className="rc-params-grid"
                  style={{
                    padding: '16px',
                    display: 'grid',
                    gridTemplateColumns: '1fr 1fr',
                    gap: '12px',
                    alignItems: 'end',
                  }}
                >
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8' }}>
                      <Users size={12} style={{ display: 'inline', marginRight: 4 }} />
                      Customer
                    </label>
                    <Select
                      value={customerId || ''}
                      onValueChange={() => {}}
                      disabled
                      options={customers.map((c) => ({ value: String(c.customerId), label: c.customerName }))}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8' }}>
                      <Droplets size={12} style={{ display: 'inline', marginRight: 4 }} />
                      Color
                    </label>
                    <Select
                      value={selectedColorId ? String(selectedColorId) : ''}
                      onValueChange={() => {}}
                      disabled
                      options={queueColors.map((c) => ({ value: String(c.colorMasterId), label: c.colorName }))}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8' }}>
                      <Layers size={12} style={{ display: 'inline', marginRight: 4 }} />
                      Fabric
                    </label>
                    <input
                      className="form-input"
                      value={contextFabricName || '—'}
                      disabled
                      style={{ background: '#f8fafc', height: 38 }}
                    />
                  </div>
                  <div className="form-group" style={{ marginBottom: 0, gridColumn: '1 / -1' }}>
                    <label className="form-label" style={{ fontSize: '11px', fontWeight: 800, textTransform: 'uppercase', color: '#94a3b8' }}>
                      <FlaskConical size={12} style={{ display: 'inline', marginRight: 4 }} />
                      MLR number
                    </label>
                    {enquiryItemStatus === 6 || enquiryItemStatus === 7 ? (
                      <input
                        className="form-input"
                        value={getMlrCode()}
                        disabled
                        style={{ background: '#f8fafc', height: 38 }}
                      />
                    ) : (
                      <Select
                        value={selectedMlrId ? String(selectedMlrId) : ''}
                        onValueChange={(v) => {
                          const id = Number(v);
                          if (Number.isNaN(id)) return;
                          void loadMlrSnapshot(id);
                        }}
                        disabled={!canUpdateOrders || queueMlrs.length === 0}
                        options={queueMlrs.map((m) => ({
                          value: String(m.id),
                          label: m.mlrCode ?? `MLR${m.id}`,
                        }))}
                      />
                    )}
                  </div>
                </div>
              </div>

              {(routeIds.process.length > 0 || routeIds.finish.length > 0) && (
                <div className="rc-params-card quotation-routes-card" style={{ marginTop: 12, overflowX: 'auto' }}>
                  <div
                    style={{
                      padding: '10px 16px',
                      borderBottom: '1px solid #e2e8f0',
                      fontWeight: 800,
                      fontSize: 11,
                      textTransform: 'uppercase',
                      letterSpacing: '0.06em',
                      color: '#64748b',
                    }}
                  >
                    {'Process & finish routes'}
                  </div>
                  <table
                    className="quotation-routes-table"
                    style={{
                      width: '100%',
                      borderCollapse: 'collapse',
                      fontSize: 12,
                      whiteSpace: 'nowrap',
                      tableLayout: 'fixed',
                    }}
                  >
                    <colgroup>
                      <col style={{ width: '28%' }} />
                      <col style={{ width: '18%' }} />
                      <col style={{ width: '22%' }} />
                      <col style={{ width: '32%' }} />
                    </colgroup>
                    <thead>
                      <tr style={{ background: '#f8fafc' }}>
                        <th style={{ textAlign: 'left', padding: '8px 12px', borderBottom: '1px solid #e2e8f0' }}>Name</th>
                        <th style={{ textAlign: 'left', padding: '8px 12px', borderBottom: '1px solid #e2e8f0' }}>Type</th>
                        <th style={{ textAlign: 'right', padding: '8px 12px', borderBottom: '1px solid #e2e8f0' }}>Rate</th>
                        <th style={{ textAlign: 'right', padding: '8px 12px', borderBottom: '1px solid #e2e8f0' }}>Confirmed Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {routeIds.process.map((rid) => {
                        const r = processRoutesMaster.find((x) => Number(x.routeId) === Number(rid));
                        const rk = routeRateKey('process', rid);
                        return (
                          <tr key={`p-${rid}`}>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>{r?.routeName ?? '—'}</td>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>
                              <span className="enquiry-route-badge enquiry-route-badge--process">Process route</span>
                            </td>
                            <td style={{ textAlign: 'right', padding: '8px 12px', borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>
                              {formatCurrency(r?.rate)}
                            </td>
                            <td style={{ padding: '6px 12px', borderBottom: '1px solid #f1f5f9' }}>
                              <input
                                className="form-input"
                                type="number"
                                step="0.01"
                                style={{ height: 32, textAlign: 'right' }}
                                value={routeConfirmedByKey[rk] ?? ''}
                                onChange={(e) =>
                                  setRouteConfirmedByKey((prev) => ({ ...prev, [rk]: e.target.value }))
                                }
                                disabled={!canUpdateOrders || enquiryItemStatus === 6 || enquiryItemStatus === 7}
                              />
                            </td>
                          </tr>
                        );
                      })}
                      {routeIds.finish.map((rid) => {
                        const r = finishRoutesMaster.find((x) => Number(x.routeId) === Number(rid));
                        const rk = routeRateKey('finish', rid);
                        return (
                          <tr key={`f-${rid}`}>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>{r?.routeName ?? '—'}</td>
                            <td style={{ padding: '8px 12px', borderBottom: '1px solid #f1f5f9' }}>
                              <span className="enquiry-route-badge enquiry-route-badge--finish">Finish route</span>
                            </td>
                            <td style={{ textAlign: 'right', padding: '8px 12px', borderBottom: '1px solid #f1f5f9', color: '#64748b' }}>
                              {formatCurrency(r?.rate)}
                            </td>
                            <td style={{ padding: '6px 12px', borderBottom: '1px solid #f1f5f9' }}>
                              <input
                                className="form-input"
                                type="number"
                                step="0.01"
                                style={{ height: 32, textAlign: 'right' }}
                                value={routeConfirmedByKey[rk] ?? ''}
                                onChange={(e) =>
                                  setRouteConfirmedByKey((prev) => ({ ...prev, [rk]: e.target.value }))
                                }
                                disabled={!canUpdateOrders || enquiryItemStatus === 6 || enquiryItemStatus === 7}
                              />
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {hasCalculated && (
                <div className="calculation-results" style={{ marginTop: 12 }}>
                  <RecipeEditor
                    stages={stages as EditorStageData[]}
                    onChange={(newStages) => setStages(newStages as StageData[])}
                    chemicals={chemicals}
                    dyes={dyes}
                    allProcessStages={allProcessStages}
                    customerName={getCustomerName()}
                    colorName={getColorName()}
                    mlrCode={getMlrCode()}
                    onSave={() => handleSaveQuotation()}
                    onCancel={() => {}}
                    readOnly={!canUpdateOrders || enquiryItemStatus === 6 || enquiryItemStatus === 7}
                    hideCancel
                    saveButtonText="Save Quotation"
                    showSummarySideBar={false}
                  />
                </div>
              )}
            </div>

            <div style={{ position: 'sticky', top: '80px', display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="rc-summary-card" style={{ background: '#fff', border: '1px solid #e2e8f0', borderRadius: '16px', overflow: 'hidden', boxShadow: '0 4px 6px -1px rgba(0, 0, 0, 0.1)' }}>
                <div
                  style={{
                    background: 'var(--app-primary-surface-gradient)',
                    color: '#fff',
                    padding: '20px',
                    textAlign: 'center',
                    borderBottom: '1px solid rgba(56, 189, 248, 0.2)',
                  }}
                >
                  <div style={{ textTransform: 'uppercase', fontSize: '11px', fontWeight: 700, letterSpacing: '1px', opacity: 0.8, marginBottom: '4px' }}>
                    Calculated rate
                  </div>
                  <div style={{ fontSize: '28px', fontWeight: 800 }}>{formatCurrency(grandTotal)}</div>
                </div>
                <div style={{ padding: '20px', display: 'flex', flexDirection: 'column', gap: 12 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 8, borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Chemical cost</span>
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalChemicalCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Dye cost</span>
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(totalDyeCost)}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', paddingBottom: 12, borderBottom: '1px solid #f1f5f9' }}>
                    <span style={{ color: '#64748b', fontSize: '13px', fontWeight: 500 }}>Recipe total</span>
                    <span style={{ fontWeight: 700, color: '#1e293b' }}>{formatCurrency(recipeTotal)}</span>
                  </div>
                  {hasRouteRows ? (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: '#64748b' }}>
                        Route confirmed total
                      </label>
                      <div style={{ fontSize: 18, fontWeight: 800, color: '#0f172a' }}>{formatCurrency(sumRouteConfirmed)}</div>
                      <div style={{ fontSize: 11, color: '#94a3b8', marginTop: 4 }}>Edit amounts in the routes table.</div>
                    </div>
                  ) : (
                    <div className="form-group" style={{ marginBottom: 0 }}>
                      <label className="form-label" style={{ fontSize: 11, fontWeight: 800, textTransform: 'uppercase', color: '#64748b' }}>
                        Confirmed rate {linkedLabCardId ? '(from selected lab card)' : ''}
                      </label>
                      <input
                        className="form-input"
                        type="number"
                        step="0.01"
                        value={confirmedRateWorkflow}
                        onChange={(e) => setConfirmedRateWorkflow(e.target.value)}
                        disabled={
                          !canUpdateOrders ||
                          enquiryItemStatus === 6 ||
                          enquiryItemStatus === 7 ||
                          !!linkedLabCardId
                        }
                        readOnly={!!linkedLabCardId}
                      />
                    </div>
                  )}
                </div>
              </div>

              {linkedLabCardId ? (
                <p style={{ fontSize: 12, color: '#64748b', margin: '8px 0 0' }}>
                  Rates are auto-filled from the selected lab card&apos;s rate calculation.
                </p>
              ) : null}

              {canUpdateOrders && enquiryItemStatus !== 6 && enquiryItemStatus !== 7 && (
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  style={{ background: 'var(--color-success)', borderColor: 'var(--color-success)' }}
                  onClick={() => void handleSaveQuotation()}
                  disabled={saving || !hasCalculated}
                >
                  <Save size={16} /> {saving ? 'Saving…' : 'Save quotation'}
                </button>
              )}

              {workflowQuotationOrderId && canUpdateOrders ? (
                <button
                  type="button"
                  className="btn btn-primary btn-full"
                  onClick={() => {
                    if (embedded && onGoToConvertOrder) {
                      onGoToConvertOrder();
                      return;
                    }
                    if (enquiryIdParam && enquiryItemIdParam) {
                      navigate(
                        `/enquiry/${enquiryIdParam}/items/${enquiryItemIdParam}?stage=convert-order`,
                      );
                    }
                  }}
                >
                  <ArrowRightCircle size={16} /> Convert to order
                </button>
              ) : null}
            </div>
          </div>
        )}
      </div>

      <QuotationRecipePreviewModal
        order={recipeQuotationPreview}
        onClose={() => setRecipeQuotationPreview(null)}
        customers={customers}
        colors={colors}
        processRoutes={processRoutesMaster}
        finishRoutes={finishRoutesMaster}
        addToast={addToast}
      />
    </>
  );
}
