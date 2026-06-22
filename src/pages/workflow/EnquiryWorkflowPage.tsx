import { useCallback, useEffect, useMemo, useState } from 'react';
import { Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { ThemeProvider, createTheme } from '@mui/material/styles';
import CssBaseline from '@mui/material/CssBaseline';
import Header from '../../components/Header';
import LoadingSpinner from '../../components/LoadingSpinner';
import {
  batchService,
  deliveryService,
  enquiryItemService,
  enquiryService,
  labCardService,
  orderService,
  reportsWorkflowService,
} from '../../services/api';
import type { Batch, Enquiry, EnquiryItem, Order } from '../../types/types';
import WorkflowPipelineHeader from '../../workflow/WorkflowPipelineHeader';
import WorkflowStepper from '../../workflow/WorkflowStepper';
import {
  formatEnquiryRef,
  getSuggestedStage,
  isStageUnlocked,
  type WorkflowSnapshot,
  type WorkflowStageId,
  WORKFLOW_STAGES,
} from '../../workflow/workflowStages';
import WorkflowRateCalculatorStage from '../../workflow/stages/WorkflowRateCalculatorStage';
import WorkflowLabCardStage from '../../workflow/stages/WorkflowLabCardStage';
import WorkflowQuotationStage from '../../workflow/stages/WorkflowQuotationStage';
import WorkflowConvertOrderStage from '../../workflow/stages/WorkflowConvertOrderStage';
import WorkflowProductionStage from '../../workflow/stages/WorkflowProductionStage';
import WorkflowDeliveryStage from '../../workflow/stages/WorkflowDeliveryStage';
import ReportsManagement from '../ReportsManagement';

const workflowTheme = createTheme({
  palette: {
    primary: { main: '#2563eb' },
    success: { main: '#059669' },
  },
});

function parseStage(raw: string | null): WorkflowStageId | null {
  if (!raw) return null;
  return WORKFLOW_STAGES.some((s) => s.id === raw) ? (raw as WorkflowStageId) : null;
}

export default function EnquiryWorkflowPage() {
  const { enquiryId, itemId } = useParams<{ enquiryId: string; itemId: string }>();
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();

  const [loading, setLoading] = useState(true);
  const [enquiry, setEnquiry] = useState<Enquiry | null>(null);
  const [item, setItem] = useState<EnquiryItem | null>(null);
  const [labCardStatus, setLabCardStatus] = useState<string | null>(null);
  const [quotationOrder, setQuotationOrder] = useState<Order | null>(null);
  const [productionOrder, setProductionOrder] = useState<Order | null>(null);
  const [batches, setBatches] = useState<Batch[]>([]);
  const [hasSavedMlr, setHasSavedMlr] = useState(false);
  const [hasInvoice, setHasInvoice] = useState(false);
  const [weightLoss, setWeightLoss] = useState<{
    totalWeightLossKg: number;
    totalInputKg: number;
    totalOutputKg: number;
  } | null>(null);

  const eid = Number(enquiryId);
  const iid = Number(itemId);

  const loadContext = useCallback(async () => {
    if (!eid || !iid) return;
    setLoading(true);
    try {
      const [enq, line, batchList, orders, savedMlr, deliveryCtx, reportBundle] = await Promise.all([
        enquiryService.getById(eid),
        enquiryItemService.getById(iid, {
          include: [{ relation: 'fabric' }, { relation: 'color' }],
        }),
        batchService.list(iid).catch(() => []),
        orderService.getAll({ where: { enquiryItemId: iid }, order: ['id DESC'] }).catch(() => []),
        enquiryService.getSavedMlr(eid, iid).catch(() => null),
        deliveryService.getContext(eid, iid).catch(() => null),
        reportsWorkflowService.getLineBundle(eid, iid).catch(() => null),
      ]);

      setEnquiry(enq);
      setItem(line);
      setBatches(batchList);
      setHasSavedMlr(Boolean(savedMlr));
      setHasInvoice(Boolean(deliveryCtx?.invoice?.invoiceNo));

      const wl = (reportBundle as { weightLoss?: { totalWeightLossKg?: number; totalInputKg?: number; totalOutputKg?: number } } | null)
        ?.weightLoss;
      if (wl && Number(wl.totalWeightLossKg) > 0) {
        setWeightLoss({
          totalWeightLossKg: Number(wl.totalWeightLossKg),
          totalInputKg: Number(wl.totalInputKg ?? 0),
          totalOutputKg: Number(wl.totalOutputKg ?? 0),
        });
      } else {
        setWeightLoss(null);
      }

      const orderList = Array.isArray(orders) ? orders : [];
      setQuotationOrder(orderList.find((o) => o.orderType === 'QUOTATION') ?? null);
      setProductionOrder(orderList.find((o) => o.orderType === 'ORDER') ?? null);

      try {
        const map = await labCardService.getStatusMap([iid]);
        setLabCardStatus(map?.[iid] ?? null);
      } catch {
        setLabCardStatus(null);
      }
    } finally {
      setLoading(false);
    }
  }, [eid, iid]);

  useEffect(() => {
    void loadContext();
  }, [loadContext]);

  const snapshot: WorkflowSnapshot = useMemo(() => {
    const batchStatuses = batches.map((b) => String(b.status).toLowerCase());
    const allProductionComplete =
      batches.length > 0 &&
      batchStatuses.every((s) =>
        ['production complete', 'ready for delivery', 'delivered'].includes(s),
      );
    const allBatchesInDelivery =
      batches.length > 0 &&
      batchStatuses.every((s) => ['ready for delivery', 'delivered'].includes(s));
    const allBatchesDelivered =
      batches.length > 0 && batchStatuses.every((s) => s === 'delivered');

    return {
      itemStatus: Number(item?.status ?? 0),
      labCardStatus,
      hasSavedMlr,
      hasQuotation: Boolean(quotationOrder),
      hasProductionOrder: Boolean(productionOrder),
      productionOrderConfirmed:
        String(productionOrder?.status ?? '').toUpperCase() === 'CONFIRMED',
      lotRegistered: item?.lotStatus === 'Lot In' || Number(item?.status) >= 9,
      hasBatches: batches.length > 0,
      allProductionComplete,
      allBatchesInDelivery,
      allBatchesDelivered,
      hasInvoice,
      totalWeightLossKg: weightLoss?.totalWeightLossKg,
      productionInputKg: weightLoss?.totalInputKg,
      productionOutputKg: weightLoss?.totalOutputKg,
    };
  }, [item, labCardStatus, hasSavedMlr, quotationOrder, productionOrder, batches, hasInvoice, weightLoss]);

  const stageFromUrl = parseStage(searchParams.get('stage'));
  const activeStage = stageFromUrl ?? getSuggestedStage(snapshot);

  useEffect(() => {
    if (!stageFromUrl && !loading && item) {
      setSearchParams({ stage: activeStage }, { replace: true });
    }
  }, [stageFromUrl, activeStage, loading, item, setSearchParams]);

  const handleStageSelect = (stage: WorkflowStageId) => {
    if (!isStageUnlocked(stage, snapshot)) return;
    setSearchParams({ stage });
  };

  const handleGoToDelivery = () => {
    setSearchParams({ stage: 'delivery' });
    void loadContext();
  };

  if (!eid || !iid) return <Navigate to="/enquiry" replace />;
  if (loading && !item) return <LoadingSpinner />;
  if (!enquiry || !item) return <div className="page-content empty-state">Enquiry line not found.</div>;

  const subRef = formatEnquiryRef(eid, item.lineNo);
  const parentRef = formatEnquiryRef(eid);

  const stageContent = (() => {
    switch (activeStage) {
      case 'rate-calculator':
        return <WorkflowRateCalculatorStage enquiryId={eid} enquiryItemId={iid} />;
      case 'lab-card':
        return <WorkflowLabCardStage enquiryId={eid} enquiryItemId={iid} />;
      case 'quotation':
        return (
          <WorkflowQuotationStage
            enquiryId={eid}
            enquiryItemId={iid}
            enquiry={enquiry}
            item={item}
            quotationOrder={quotationOrder}
            productionOrder={productionOrder}
            onRefresh={() => void loadContext()}
          />
        );
      case 'convert-order':
        return (
          <WorkflowConvertOrderStage
            enquiryId={eid}
            enquiryItemId={iid}
            enquiry={enquiry}
            item={item}
            productionOrder={productionOrder}
            onConverted={() => void loadContext()}
          />
        );
      case 'production':
        return (
          <WorkflowProductionStage
            enquiryId={eid}
            enquiryItemId={iid}
            item={item}
            productionOrder={productionOrder}
            productionOrderConfirmed={
              String(productionOrder?.status ?? '').toUpperCase() === 'CONFIRMED'
            }
            onRefresh={() => void loadContext()}
            onGoToDelivery={handleGoToDelivery}
          />
        );
      case 'delivery':
        return (
          <WorkflowDeliveryStage
            enquiryId={eid}
            enquiryItemId={iid}
            onRefresh={() => void loadContext()}
          />
        );
      case 'reports':
        return (
          <ReportsManagement
            embedded
            initialEnquiryId={eid}
            initialEnquiryItemId={iid}
            enquiry={enquiry}
            item={item}
          />
        );
      default:
        return null;
    }
  })();

  return (
    <ThemeProvider theme={workflowTheme}>
      <CssBaseline />
      <Header
        breadcrumbs={[
          { label: 'Enquiry', onClick: () => navigate('/enquiry') },
          { label: parentRef, onClick: () => navigate(`/enquiry/${eid}`) },
          { label: subRef, active: true },
        ]}
        showSearch={false}
      />

      <div className="page-content workflow-page workflow-page--pipeline">
        <WorkflowPipelineHeader
          enquiry={enquiry}
          item={item}
          snapshot={snapshot}
          productionOrder={productionOrder}
          quotationOrder={quotationOrder}
          labCardStatus={labCardStatus}
        />

        <section className="workflow-stepper-section">
          <WorkflowStepper
            activeStage={activeStage}
            snapshot={snapshot}
            onStageSelect={handleStageSelect}
          />
        </section>

        <section className="workflow-stage-content">{stageContent}</section>
      </div>
    </ThemeProvider>
  );
}
