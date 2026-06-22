import {
  deriveItemStageLabel,
  formatEnquiryRef,
  getProgressPercent,
  getStageStatuses,
  WORKFLOW_STAGES,
  type WorkflowSnapshot,
} from './workflowStages';
import type { Enquiry, EnquiryItem, Order } from '../types/types';

type Props = {
  enquiry: Enquiry;
  item: EnquiryItem;
  snapshot: WorkflowSnapshot;
  productionOrder?: Order | null;
  quotationOrder?: Order | null;
  labCardStatus?: string | null;
};

export default function WorkflowPipelineHeader({
  enquiry,
  item,
  snapshot,
  productionOrder,
  quotationOrder,
  labCardStatus,
}: Props) {
  const parentRef = formatEnquiryRef(Number(enquiry.id));
  const subRef = formatEnquiryRef(Number(enquiry.id), item.lineNo);
  const customer = enquiry.companyName || enquiry.customerName || '—';
  const contact = enquiry.phone || enquiry.email || '—';
  const fabric = item.fabric?.fabricName || '—';
  const color = item.color?.colorName || '—';
  const stageLabel = deriveItemStageLabel(snapshot);
  const progress = getProgressPercent(snapshot);
  const stageStatuses = getStageStatuses(snapshot);

  const inwardDc = productionOrder?.inwardDcNumber || '—';

  const cells = [
    { label: 'Enquiry ID', value: parentRef },
    { label: 'Sub ID', value: subRef },
    { label: 'Customer', value: customer },
    { label: 'Contact', value: contact },
    { label: 'Order no', value: productionOrder?.orderNo || '—' },
    { label: 'Quotation', value: quotationOrder?.orderNo || '—' },
    { label: 'Purchase order', value: productionOrder?.purchaseOrderNumber || '—' },
    { label: 'Customer DC', value: productionOrder?.custDcNo || enquiry.dcNo || '—' },
    { label: 'Enquiry DC', value: enquiry.dcNo || '—' },
    { label: 'Lab card', value: labCardStatus || '—' },
    { label: 'Lot status', value: item.lotStatus || 'Not received' },
    { label: 'Inward DC', value: inwardDc },
    { label: 'Fabric', value: fabric },
    { label: 'Color', value: color },
    { label: 'Weight', value: item.weight != null ? `${item.weight} kg` : '—' },
    ...(snapshot.totalWeightLossKg != null && snapshot.totalWeightLossKg > 0
      ? [
          {
            label: 'Production weight loss',
            value: `${snapshot.totalWeightLossKg.toFixed(2)} kg`,
          },
          ...(snapshot.productionInputKg != null && snapshot.productionOutputKg != null
            ? [
                {
                  label: 'Production in → out',
                  value: `${snapshot.productionInputKg.toFixed(2)} → ${snapshot.productionOutputKg.toFixed(2)} kg`,
                },
              ]
            : []),
        ]
      : []),
    { label: 'Pipeline stage', value: stageLabel },
  ];

  return (
    <section className="wf-context-strip wf-context-strip--full">
      <div className="wf-context-strip__main">
        <div className="wf-context-strip__identity">
          <span className="wf-context-strip__enq">{parentRef}</span>
          <span className="wf-context-strip__sub">{subRef}</span>
          <span className="wf-context-strip__status badge badge-info">{stageLabel}</span>
        </div>
        <div className="wf-context-strip__progress">
          <span className="wf-context-strip__progress-label">{progress}% complete</span>
          <div className="wf-context-strip__progress-bar" role="progressbar" aria-valuenow={progress}>
            <span style={{ width: `${progress}%` }} />
          </div>
        </div>
      </div>
      <div className="wf-context-strip__grid wf-context-strip__grid--wide">
        {cells.map((c) => (
          <div key={c.label} className="wf-context-strip__cell">
            <span>{c.label}</span>
            <strong title={c.value}>{c.value}</strong>
          </div>
        ))}
      </div>
      <div className="wf-context-strip__stages">
        {WORKFLOW_STAGES.map((st) => {
          const stStatus = stageStatuses[st.id];
          return (
            <span
              key={st.id}
              className={`wf-context-strip__stage-chip wf-context-strip__stage-chip--${stStatus}`}
            >
              {st.shortLabel}
            </span>
          );
        })}
      </div>
    </section>
  );
}
