import { ENQUIRY_STATUS } from '../types/types';

export type WorkflowStageId =
  | 'rate-calculator'
  | 'lab-card'
  | 'quotation'
  | 'convert-order'
  | 'production'
  | 'delivery'
  | 'reports';

export type StageStatus = 'pending' | 'in_progress' | 'completed';

export interface WorkflowStageDef {
  id: WorkflowStageId;
  label: string;
  shortLabel: string;
}

export const WORKFLOW_STAGES: WorkflowStageDef[] = [
  { id: 'rate-calculator', label: 'Rate Calculator', shortLabel: 'Rate Calc' },
  { id: 'lab-card', label: 'Lab Card', shortLabel: 'Lab Card' },
  { id: 'quotation', label: 'Quotation', shortLabel: 'Quotation' },
  { id: 'convert-order', label: 'Convert To Order', shortLabel: 'Order' },
  { id: 'production', label: 'Production', shortLabel: 'Production' },
  { id: 'delivery', label: 'Delivery', shortLabel: 'Delivery' },
  { id: 'reports', label: 'Reports', shortLabel: 'Reports' },
];

export interface WorkflowSnapshot {
  itemStatus: number;
  labCardStatus?: string | null;
  hasSavedMlr?: boolean;
  hasQuotation?: boolean;
  hasProductionOrder?: boolean;
  productionOrderConfirmed?: boolean;
  lotRegistered?: boolean;
  hasBatches?: boolean;
  allProductionComplete?: boolean;
  allBatchesInDelivery?: boolean;
  allBatchesDelivered?: boolean;
  hasInvoice?: boolean;
  totalWeightLossKg?: number;
  productionInputKg?: number;
  productionOutputKg?: number;
}

export function formatEnquiryRef(enquiryId: number, lineNo?: number | null): string {
  return `ENQ${10000 + enquiryId}${lineNo != null ? `-${lineNo}` : ''}`;
}

export function deriveItemStageLabel(snapshot: WorkflowSnapshot): string {
  const s = snapshot.itemStatus;
  if (snapshot.hasInvoice || snapshot.allBatchesDelivered || s >= 12) return 'Delivered';
  if (s >= 11) return ENQUIRY_STATUS[11];
  if (s >= 10) return ENQUIRY_STATUS[10];
  if (snapshot.lotRegistered || s >= 9) return ENQUIRY_STATUS[9];
  if (s >= 8) return ENQUIRY_STATUS[8];
  if (snapshot.hasProductionOrder || s >= 7) return ENQUIRY_STATUS[7];
  if (s >= 6) return ENQUIRY_STATUS[6];
  if (s >= 5) return ENQUIRY_STATUS[5];
  if (snapshot.labCardStatus === 'Selected') return 'Lab Card Selected';
  if (snapshot.labCardStatus) return `Lab Card (${snapshot.labCardStatus})`;
  if (s >= 4 || snapshot.hasSavedMlr) return ENQUIRY_STATUS[4];
  if (s >= 3) return ENQUIRY_STATUS[3];
  return ENQUIRY_STATUS[s as keyof typeof ENQUIRY_STATUS] ?? 'In Progress';
}

export function getStageStatuses(snapshot: WorkflowSnapshot): Record<WorkflowStageId, StageStatus> {
  const s = snapshot.itemStatus;
  const labSelected = snapshot.labCardStatus === 'Selected';

  const rateDone = s >= 4 || Boolean(snapshot.hasSavedMlr);
  const labDone = labSelected || s >= 5;
  const quotationDone = s >= 6 || Boolean(snapshot.hasQuotation);
  const convertDone = Boolean(snapshot.hasProductionOrder) || s >= 7;
  const productionDone =
    Boolean(snapshot.allBatchesInDelivery) || s >= 11 || Boolean(snapshot.allBatchesDelivered);
  const deliveryDone =
    Boolean(snapshot.hasInvoice) || s >= 12 || Boolean(snapshot.allBatchesDelivered);

  const rateActive = s >= 3 && !rateDone;
  const labActive = rateDone && !labDone;
  const quotationActive = labDone && !quotationDone;
  const convertActive = (s >= 7 || quotationDone) && !convertDone;
  const productionActive =
    convertDone && snapshot.productionOrderConfirmed && !productionDone;
  const deliveryActive = productionDone && !deliveryDone;

  const pick = (done: boolean, active: boolean): StageStatus =>
    done ? 'completed' : active ? 'in_progress' : 'pending';

  return {
    'rate-calculator': pick(rateDone, rateActive || s === 3),
    'lab-card': pick(labDone, labActive),
    quotation: pick(quotationDone, quotationActive),
    'convert-order': pick(convertDone, convertActive),
    production: pick(productionDone, productionActive),
    delivery: pick(deliveryDone, deliveryActive),
    reports: deliveryDone ? 'completed' : convertDone ? 'in_progress' : 'pending',
  };
}

export function isStageUnlocked(stageId: WorkflowStageId, snapshot: WorkflowSnapshot): boolean {
  const statuses = getStageStatuses(snapshot);
  const order = WORKFLOW_STAGES.map((x) => x.id);
  const idx = order.indexOf(stageId);
  if (idx <= 0) return true;
  if (stageId === 'reports') return snapshot.hasProductionOrder || snapshot.itemStatus >= 7;

  const prev = order[idx - 1];
  if (prev === 'rate-calculator') return true;
  if (stageId === 'lab-card') return statuses['rate-calculator'] === 'completed' || snapshot.itemStatus >= 4;
  if (stageId === 'quotation') return snapshot.labCardStatus === 'Selected' || snapshot.itemStatus >= 5;
  if (stageId === 'convert-order') return snapshot.itemStatus >= 7 || statuses.quotation === 'completed';
  if (stageId === 'production') {
    return Boolean(snapshot.productionOrderConfirmed);
  }
  if (stageId === 'delivery') {
    return (
      Boolean(snapshot.hasBatches) &&
      (Boolean(snapshot.allProductionComplete) ||
        Boolean(snapshot.allBatchesInDelivery) ||
        snapshot.itemStatus >= 10)
    );
  }

  return statuses[prev] === 'completed';
}

export function getSuggestedStage(snapshot: WorkflowSnapshot): WorkflowStageId {
  const statuses = getStageStatuses(snapshot);
  const inProgress = WORKFLOW_STAGES.find((st) => statuses[st.id] === 'in_progress');
  if (inProgress && isStageUnlocked(inProgress.id, snapshot)) return inProgress.id;

  for (const st of WORKFLOW_STAGES) {
    if (statuses[st.id] !== 'completed' && isStageUnlocked(st.id, snapshot)) return st.id;
  }
  return 'reports';
}

export function getProgressPercent(snapshot: WorkflowSnapshot): number {
  const statuses = getStageStatuses(snapshot);
  const completed = WORKFLOW_STAGES.filter((st) => statuses[st.id] === 'completed').length;
  return Math.round((completed / WORKFLOW_STAGES.length) * 100);
}

export function stageStatusBadgeClass(status: StageStatus): string {
  switch (status) {
    case 'completed':
      return 'badge-success';
    case 'in_progress':
      return 'badge-warning';
    default:
      return 'badge-pending';
  }
}
