import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import LoadingSpinner from '../components/LoadingSpinner';
import QuotationRecipePreviewModal from '../components/QuotationRecipePreviewModal';
import LabCardPreviewModal from '../components/LabCardPreviewModal';
import DeliveryInvoicePreviewModal from '../components/DeliveryInvoicePreviewModal';
import { Select } from '../components/ui/select';
import { useToast } from '../components/Toast';
import {
  colorService,
  customerService,
  deliveryService,
  enquiryService,
  finishRouteService,
  orderService,
  processRouteService,
  reportsWorkflowService,
  batchService,
  mlrService,
} from '../services/api';
import type { ColorMaster, CustomerMaster, Enquiry, EnquiryItem, FinishRoute, LabCard, Order, ProcessRoute, EnquiryItemSavedMlr, Batch } from '../types/types';
import { exportDeliveryInvoiceToPdf, type DeliveryContext } from '../utils/deliveryInvoiceExport';
import {
  exportOrderQuotationToExcel,
  exportOrderQuotationToPdf,
} from '../utils/orderQuotationExport';
import { exportLabCardToPdf } from '../utils/labCardPdf';
import { buildJobCardExportData, exportJobCardToPdf } from '../utils/jobCardExport';
import {
  computeSavedMlrGrandTotal,
  exportSavedMlrToExcel,
  exportSavedMlrToPdf,
  savedMlrToHistoryRow,
} from '../utils/savedMlrReportExport';
import JobCardPreviewModal from '../components/JobCardPreviewModal';
import MlrHistoryPreviewModal from '../components/MlrHistoryPreviewModal';
import type { JobCardExportData } from '../utils/jobCardExport';
import type { MlrRecipeHistory } from '../types/types';
import { formatEnquiryRef } from '../workflow/workflowStages';
import { Eye, FileSpreadsheet, FileText } from 'lucide-react';

type WeightLossSummary = {
  totalWeightLossKg: number;
  totalInputKg: number;
  totalOutputKg: number;
  batches?: Array<{ batchId: string; inputKg: number; outputKg: number; lossKg: number }>;
};

type LineBundle = {
  enquiryId: number;
  enquiryItemId: number;
  lineNo?: number;
  quotation?: Order | null;
  productionOrder?: Order | null;
  labCard?: LabCard | null;
  invoice?: { invoiceNo?: string; id?: number; createdAt?: string } | null;
  savedMlr?: EnquiryItemSavedMlr | null;
  batches?: Batch[];
  weightLoss?: WeightLossSummary;
  machineUsage?: Array<{
    machineMasterId: number;
    machineCode: string;
    machineName: string;
    batchCount: number;
    totalHours: number;
    totalKg: number;
  }>;
};

type ReportsManagementProps = {
  embedded?: boolean;
  initialEnquiryId?: number;
  initialEnquiryItemId?: number;
  enquiry?: Enquiry | null;
  item?: EnquiryItem | null;
};

export default function ReportsManagement({
  embedded = false,
  initialEnquiryId,
  initialEnquiryItemId,
  enquiry: pipelineEnquiry,
  item: pipelineItem,
}: ReportsManagementProps = {}) {
  const { addToast } = useToast();
  const [enquiries, setEnquiries] = useState<Enquiry[]>([]);
  const [loadingEnquiries, setLoadingEnquiries] = useState(!embedded);
  const [selectedEnquiryId, setSelectedEnquiryId] = useState(initialEnquiryId ?? 0);
  const [selectedItemId, setSelectedItemId] = useState(initialEnquiryItemId ?? 0);
  const [bundle, setBundle] = useState<LineBundle | null>(null);
  const [deliveryContext, setDeliveryContext] = useState<DeliveryContext | null>(null);
  const [machineUsage, setMachineUsage] = useState<LineBundle['machineUsage']>([]);
  const [loading, setLoading] = useState(false);

  const [customers, setCustomers] = useState<CustomerMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [processRoutes, setProcessRoutes] = useState<ProcessRoute[]>([]);
  const [finishRoutes, setFinishRoutes] = useState<FinishRoute[]>([]);

  const [previewQuotation, setPreviewQuotation] = useState<Order | null>(null);
  const [previewLabCard, setPreviewLabCard] = useState<LabCard | null>(null);
  const [previewInvoice, setPreviewInvoice] = useState<DeliveryContext | null>(null);
  const [previewJobCard, setPreviewJobCard] = useState<JobCardExportData | null>(null);
  const [previewSavedMlr, setPreviewSavedMlr] = useState<MlrRecipeHistory | null>(null);
  const [jobCardBatchId, setJobCardBatchId] = useState<string>('');
  const [mlrs, setMlrs] = useState<Array<{ id?: number; mlrCode?: string }>>([]);

  useEffect(() => {
    if (initialEnquiryId) setSelectedEnquiryId(initialEnquiryId);
    if (initialEnquiryItemId) setSelectedItemId(initialEnquiryItemId);
  }, [initialEnquiryId, initialEnquiryItemId]);

  useEffect(() => {
    if (embedded) return;
    void Promise.all([
      enquiryService.getAll({ order: ['id DESC'], limit: 200, include: [{ relation: 'items' }] }),
      customerService.getAll(),
      colorService.getAll(),
      processRouteService.getAll(),
      finishRouteService.getAll(),
      reportsWorkflowService.getMachineUsage(),
      mlrService.getAll(),
    ]).then(([enq, cust, col, proc, fin, machines, mlrList]) => {
      setEnquiries(Array.isArray(enq) ? enq : []);
      setCustomers(cust);
      setColors(col);
      setProcessRoutes(proc);
      setFinishRoutes(fin);
      setMachineUsage(machines);
      setMlrs(Array.isArray(mlrList) ? mlrList : []);
    }).finally(() => setLoadingEnquiries(false));
  }, [embedded]);

  useEffect(() => {
    if (!embedded) return;
    void Promise.all([
      customerService.getAll(),
      colorService.getAll(),
      processRouteService.getAll(),
      finishRouteService.getAll(),
      reportsWorkflowService.getMachineUsage(),
      mlrService.getAll(),
    ]).then(([cust, col, proc, fin, machines, mlrList]) => {
      setCustomers(cust);
      setColors(col);
      setProcessRoutes(proc);
      setFinishRoutes(fin);
      setMachineUsage(machines);
      setMlrs(Array.isArray(mlrList) ? mlrList : []);
    });
  }, [embedded]);

  const selectedEnquiry = useMemo(() => {
    if (embedded && pipelineEnquiry) return pipelineEnquiry;
    return enquiries.find((e) => Number(e.id) === selectedEnquiryId) ?? null;
  }, [embedded, pipelineEnquiry, enquiries, selectedEnquiryId]);

  const selectedLine = useMemo(() => {
    if (embedded && pipelineItem) return pipelineItem;
    return selectedEnquiry?.items?.find((i) => Number(i.id) === selectedItemId) ?? null;
  }, [embedded, pipelineItem, selectedEnquiry, selectedItemId]);

  const itemOptions = useMemo(
    () =>
      (selectedEnquiry?.items ?? []).map((it) => ({
        value: String(it.id),
        label: `ENQ${10000 + Number(selectedEnquiryId)}-${it.lineNo ?? '—'}`,
      })),
    [selectedEnquiry, selectedEnquiryId],
  );

  const enquiryOptions = useMemo(
    () =>
      enquiries.map((e) => ({
        value: String(e.id),
        label: `ENQ${10000 + Number(e.id)} · ${e.companyName || e.customerName || 'Customer'}`,
      })),
    [enquiries],
  );

  const loadBundle = useCallback(async () => {
    if (!selectedEnquiryId || !selectedItemId) {
      setBundle(null);
      setDeliveryContext(null);
      return;
    }
    setLoading(true);
    try {
      const [b, ctx] = await Promise.all([
        reportsWorkflowService.getLineBundle(selectedEnquiryId, selectedItemId) as Promise<LineBundle>,
        deliveryService.getContext(selectedEnquiryId, selectedItemId).catch(() => null),
      ]);
      setBundle(b);
      setDeliveryContext(ctx);
      const batches = (b as LineBundle)?.batches;
      if (batches?.length) {
        setJobCardBatchId(String(batches[0].batchId));
      }
    } finally {
      setLoading(false);
    }
  }, [selectedEnquiryId, selectedItemId]);

  useEffect(() => {
    void loadBundle();
  }, [loadBundle]);

  const subRef = selectedEnquiryId && selectedItemId
    ? formatEnquiryRef(selectedEnquiryId, selectedLine?.lineNo)
    : '';

  const parentRef = selectedEnquiryId ? formatEnquiryRef(selectedEnquiryId) : '';
  const customerLabel =
    selectedEnquiry?.companyName || selectedEnquiry?.customerName || 'Customer';

  const chartData = useMemo(
    () =>
      (machineUsage ?? []).map((m) => ({
        name: m.machineCode,
        hours: m.totalHours,
        batches: m.batchCount,
        kg: m.totalKg,
      })),
    [machineUsage],
  );

  const batchList = bundle?.batches ?? [];
  const primaryBatch = batchList[0];
  const savedMlrTotals = bundle?.savedMlr
    ? computeSavedMlrGrandTotal(bundle.savedMlr, processRoutes, finishRoutes)
    : null;
  const savedMlrMeta = bundle?.savedMlr
    ? {
        companyName: selectedEnquiry?.companyName || selectedEnquiry?.customerName,
        fabricName: selectedLine?.fabric?.fabricName,
        colorName: selectedLine?.color?.colorName,
        mlrCode: mlrs.find((m) => m.id === bundle.savedMlr?.mlrId)?.mlrCode,
        grandTotal: savedMlrTotals?.grandTotal,
      }
    : null;

  const openJobCardPreview = async (batchId: string) => {
    try {
      const details = await batchService.getComprehensiveDetails(batchId);
      const data = buildJobCardExportData(details as Record<string, unknown>);
      setPreviewJobCard(data);
    } catch {
      addToast('error', 'Failed to load job card');
    }
  };

  const downloadJobCard = async (batchId: string) => {
    try {
      const details = await batchService.getComprehensiveDetails(batchId);
      const data = buildJobCardExportData(details as Record<string, unknown>);
      await exportJobCardToPdf(data, addToast);
    } catch {
      addToast('error', 'Failed to export job card');
    }
  };

  return (
    <div className={`page-content workflow-page${embedded ? ' workflow-page--embedded-reports' : ''}`}>
      {!embedded ? (
        <div className="workflow-page__title-row">
          <div>
            <h2>Reports</h2>
            <p>Preview and download lab card, quotation, invoice, and machine usage analytics.</p>
          </div>
        </div>
      ) : (
        <div className="workflow-stage-panel__intro wf-stage-intro--compact">
          <h4>Reports</h4>
          <p>Documents and machine usage for this enquiry line.</p>
        </div>
      )}

      {embedded ? (
        <div className="wf-line-lock">
          <div className="wf-line-lock__cell">
            <span>Enquiry</span>
            <strong>{parentRef} · {customerLabel}</strong>
          </div>
          <div className="wf-line-lock__cell">
            <span>Sub ID</span>
            <strong>{subRef}</strong>
          </div>
        </div>
      ) : (
        <div className="workflow-lot-form wf-reports-filters">
          {loadingEnquiries ? (
            <LoadingSpinner />
          ) : (
            <>
              <div className="form-group">
                <label className="form-label">Enquiry</label>
                <Select
                  value={selectedEnquiryId ? String(selectedEnquiryId) : ''}
                  onValueChange={(v) => {
                    setSelectedEnquiryId(Number(v) || 0);
                    setSelectedItemId(0);
                  }}
                  options={[{ value: '', label: 'Select enquiry…' }, ...enquiryOptions]}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Enquiry sub ID</label>
                <Select
                  value={selectedItemId ? String(selectedItemId) : ''}
                  onValueChange={(v) => setSelectedItemId(Number(v) || 0)}
                  disabled={!selectedEnquiryId}
                  options={[{ value: '', label: 'Select sub ID…' }, ...itemOptions]}
                />
              </div>
            </>
          )}
        </div>
      )}

      {loading ? (
        <LoadingSpinner />
      ) : selectedItemId && bundle ? (
        <>
          {bundle.weightLoss && Number(bundle.weightLoss.totalWeightLossKg) > 0 ? (
            <div className="workflow-info-banner workflow-info-banner--success" style={{ marginBottom: 16 }}>
              Production weight loss: <strong>{Number(bundle.weightLoss.totalWeightLossKg).toFixed(2)} kg</strong>
              {' '}({Number(bundle.weightLoss.totalInputKg).toFixed(2)} kg in → {Number(bundle.weightLoss.totalOutputKg).toFixed(2)} kg out)
            </div>
          ) : null}
          <div className="wf-xls-table-wrap">
            <table className="wf-xls-table">
              <thead>
                <tr>
                  <th>Document</th>
                  <th>Reference</th>
                  <th>Preview</th>
                  <th>Download</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td>Lab card</td>
                  <td>{bundle.labCard?.labCardNo ?? '—'}</td>
                  <td>
                    {bundle.labCard ? (
                      <button type="button" className="action-btn" title="Preview lab card" onClick={() => setPreviewLabCard(bundle.labCard!)}>
                        <Eye size={16} />
                      </button>
                    ) : '—'}
                  </td>
                  <td>
                    {bundle.labCard ? (
                      <button type="button" className="action-btn" title="Download lab card PDF" onClick={() => void exportLabCardToPdf(bundle.labCard!, addToast)}>
                        <FileText size={16} />
                      </button>
                    ) : '—'}
                  </td>
                </tr>
                <tr>
                  <td>Quotation</td>
                  <td>{bundle.quotation?.orderNo ?? '—'}</td>
                  <td>
                    {bundle.quotation ? (
                      <button type="button" className="action-btn" title="Preview quotation" onClick={async () => {
                        const full = await orderService.getById(bundle.quotation!.id!, {
                          include: [{ relation: 'customer' }, { relation: 'mlrMaster', scope: { include: [{ relation: 'colorMaster' }] } }, { relation: 'enquiryItem' }],
                        });
                        setPreviewQuotation(full);
                      }}>
                        <Eye size={16} />
                      </button>
                    ) : '—'}
                  </td>
                  <td>
                    {bundle.quotation ? (
                      <div className="action-btns">
                        <button type="button" className="action-btn" title="PDF" onClick={() => void exportOrderQuotationToPdf(bundle.quotation!, customers, colors, addToast)}>
                          <FileText size={16} />
                        </button>
                        <button type="button" className="action-btn" title="Excel" onClick={() => exportOrderQuotationToExcel(bundle.quotation!, customers, colors, addToast)}>
                          <FileSpreadsheet size={16} />
                        </button>
                      </div>
                    ) : '—'}
                  </td>
                </tr>
                <tr>
                  <td>Selected MLR (Rate calculator)</td>
                  <td>
                    {bundle.savedMlr
                      ? `MLR ${savedMlrMeta?.mlrCode ?? bundle.savedMlr.mlrId} · ${savedMlrTotals ? `₹${savedMlrTotals.grandTotal.toFixed(2)}` : '—'}`
                      : '—'}
                  </td>
                  <td>
                    {bundle.savedMlr && savedMlrMeta ? (
                      <button
                        type="button"
                        className="action-btn"
                        title="Preview saved MLR"
                        onClick={() =>
                          setPreviewSavedMlr(savedMlrToHistoryRow(bundle.savedMlr!, savedMlrMeta))
                        }
                      >
                        <Eye size={16} />
                      </button>
                    ) : '—'}
                  </td>
                  <td>
                    {bundle.savedMlr && savedMlrMeta && savedMlrTotals ? (
                      <div className="action-btns">
                        <button
                          type="button"
                          className="action-btn"
                          title="Download PDF"
                          onClick={() => exportSavedMlrToPdf(bundle.savedMlr!, savedMlrMeta, addToast)}
                        >
                          <FileText size={16} />
                        </button>
                        <button
                          type="button"
                          className="action-btn"
                          title="Download Excel"
                          onClick={() =>
                            exportSavedMlrToExcel(bundle.savedMlr!, savedMlrMeta, savedMlrTotals, addToast)
                          }
                        >
                          <FileSpreadsheet size={16} />
                        </button>
                      </div>
                    ) : '—'}
                  </td>
                </tr>
                <tr>
                  <td>Job card</td>
                  <td>
                    {batchList.length ? (
                      <Select
                        value={jobCardBatchId || String(primaryBatch?.batchId ?? '')}
                        onValueChange={(v) => setJobCardBatchId(String(v))}
                        options={batchList.map((b) => ({
                          value: b.batchId,
                          label: b.batchId,
                        }))}
                        className="h-8 text-xs"
                      />
                    ) : '—'}
                  </td>
                  <td>
                    {batchList.length ? (
                      <button
                        type="button"
                        className="action-btn"
                        title="Preview job card"
                        onClick={() => void openJobCardPreview(jobCardBatchId || primaryBatch!.batchId)}
                      >
                        <Eye size={16} />
                      </button>
                    ) : '—'}
                  </td>
                  <td>
                    {batchList.length ? (
                      <button
                        type="button"
                        className="action-btn"
                        title="Download job card PDF"
                        onClick={() => void downloadJobCard(jobCardBatchId || primaryBatch!.batchId)}
                      >
                        <FileText size={16} />
                      </button>
                    ) : '—'}
                  </td>
                </tr>
                <tr>
                  <td>Invoice</td>
                  <td>{bundle.invoice?.invoiceNo ?? deliveryContext?.invoice?.invoiceNo ?? '—'}</td>
                  <td>
                    {deliveryContext?.invoice?.invoiceNo ? (
                      <button
                        type="button"
                        className="action-btn"
                        title="Preview invoice"
                        onClick={() => setPreviewInvoice(deliveryContext)}
                      >
                        <Eye size={16} />
                      </button>
                    ) : '—'}
                  </td>
                  <td>
                    {deliveryContext?.invoice?.invoiceNo ? (
                      <button type="button" className="action-btn" title="Download invoice" onClick={() => void exportDeliveryInvoiceToPdf(deliveryContext, addToast)}>
                        <FileText size={16} />
                      </button>
                    ) : '—'}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <p className="workflow-muted wf-line-ref">Line: <strong>{subRef}</strong></p>
        </>
      ) : null}

      <section className="wf-reports-machine">
        <h3>Machine usage report</h3>
        {chartData.length === 0 ? (
          <div className="workflow-info-banner">No machine usage data yet.</div>
        ) : (
          <>
            <div style={{ width: '100%', height: 320, marginBottom: 16 }}>
              <ResponsiveContainer>
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" />
                  <XAxis dataKey="name" fontSize={11} />
                  <YAxis fontSize={11} label={{ value: 'Hours', angle: -90, position: 'insideLeft' }} />
                  <Tooltip />
                  <Bar dataKey="hours" fill="#2563eb" name="Total hours" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <div className="wf-xls-table-wrap">
              <table className="wf-xls-table">
                <thead>
                  <tr>
                    <th>Machine</th>
                    <th>Name</th>
                    <th>Batches</th>
                    <th>Total hours</th>
                    <th>Total kg</th>
                  </tr>
                </thead>
                <tbody>
                  {(machineUsage ?? []).map((m) => (
                    <tr key={m.machineMasterId}>
                      <td>{m.machineCode}</td>
                      <td>{m.machineName}</td>
                      <td>{m.batchCount}</td>
                      <td>{m.totalHours} h</td>
                      <td>{m.totalKg} kg</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </section>

      {previewQuotation ? (
        <QuotationRecipePreviewModal
          order={previewQuotation}
          onClose={() => setPreviewQuotation(null)}
          customers={customers}
          colors={colors}
          processRoutes={processRoutes}
          finishRoutes={finishRoutes}
          addToast={addToast}
        />
      ) : null}

      {previewLabCard ? (
        <LabCardPreviewModal card={previewLabCard} onClose={() => setPreviewLabCard(null)} addToast={addToast} />
      ) : null}

      {previewInvoice ? (
        <DeliveryInvoicePreviewModal context={previewInvoice} onClose={() => setPreviewInvoice(null)} />
      ) : null}

      {previewJobCard ? (
        <JobCardPreviewModal
          data={previewJobCard}
          onClose={() => setPreviewJobCard(null)}
          addToast={addToast}
        />
      ) : null}

      {previewSavedMlr ? (
        <MlrHistoryPreviewModal
          row={previewSavedMlr}
          onClose={() => setPreviewSavedMlr(null)}
          addToast={addToast}
        />
      ) : null}
    </div>
  );
}
