/* ───────────────────────── Customer Master ───────────────────────── */
export interface CustomerMaster {
  customerId?: number;
  customerName: string;
  contactPerson?: string;
  phone?: string;
  altPhone?: string;
  email?: string;
  address?: string;
  isActive?: boolean;
}

/* ───────────────────────── Brand Master ───────────────────────── */
export interface BrandMaster {
  brandId?: number;
  brandName: string;
  brandCode?: string;
  isActive?: boolean;
}

/* ───────────────────────── Fabric Master ───────────────────────── */
export interface FabricMaster {
  fabricId?: number;
  fabricName: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/* ───────────────────────── Machine Master ───────────────────────── */
export interface MachineMaster {
  machineMasterId?: number;
  machineCode?: string;
  machineName: string;
  minCapacity?: number;
  maxCapacity?: number;
  fabricType?: string;
  handledBy?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
  handler?: { id?: number; username?: string };
}

/* ───────────────────────── Light Source Master ───────────────────────── */
export interface LightSourceMaster {
  lightSourceId?: number;
  lightSourceName: string;
  description?: string;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/* ───────────────────────── Process Route Master ───────────────────────── */
export interface ProcessRoute {
  routeId?: number;
  routeName: string;
  description?: string;
  rate?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/* ───────────────────────── Finish Route Master ───────────────────────── */
export interface FinishRoute {
  routeId?: number;
  routeName: string;
  description?: string;
  rate?: number;
  isActive?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

/* ───────────────────────── Chemical Master ───────────────────────── */
export interface ChemicalMaster {
  chemicalId?: number;
  chemicalName: string;
  chemicalCode?: string;
  baseRate: number;
  unit?: string;
  supplier?: string;
  isActive?: boolean;
  brandId?: number;
  brand?: BrandMaster;
}

/* ───────────────────────── Dye Master ───────────────────────── */
export interface DyeMaster {
  dyeId?: number;
  dyeName: string;
  dyeCode?: string;
  baseRate: number;
  colorType?: string;
  supplier?: string;
  isActive?: boolean;
  brandId?: number;
  brand?: BrandMaster;
}

/* ───────────────────────── Color Master ───────────────────────── */
export interface ColorMaster {
  colorMasterId?: number;
  colorName: string;
  colorCode?: string;
  colorCategory?: string;
  isActive?: boolean;
  mlrMasters?: MlrMaster[];
}

/* ───────────────────────── MLR Master ───────────────────────── */
export interface MlrMaster {
  id?: number;
  mlrCode?: string;
  mlrName?: string;
  colorMasterId?: number;
  version?: number;
  isActive?: boolean;
  colorMaster?: ColorMaster;
}

/* ───────────────────────── Process Stage Master ───────────────────────── */
export interface ProcessStageMaster {
  stageId?: number;
  mlrId?: number;
  stageName: string;
  stageOrder: number;
  description?: string;
  isActive?: boolean;
  chemicalUsages?: ChemicalUsage[];
}

/* ───────────────────────── Chemical Usage ───────────────────────── */
export interface ChemicalUsage {
  usageId?: number;
  stageId: number;
  mlrId?: number;
  chemicalId?: number;
  dyeId?: number;
  percentage: number;
  quantity?: number;
  remarks?: string;
}

/* ───────────────────────── Rate Calculator ───────────────────────── */
export interface RateCalculatorRequest {
  customer_id: number;
  color_name?: string;
  mlr_id?: number;
  quantity?: number;
  weight?: number;
}

export interface StageItem {
  item_name: string;
  item_type: 'chemical' | 'dye';
  percentage: number;
  quantity: number;
  rate: number;
  amount: number;
}

export interface Stage {
  stage_id: number;
  stage_name: string;
  stage_order: number;
  items: StageItem[];
  stage_chemical_cost: number;
  stage_dye_cost: number;
  stage_total: number;
}

export interface RateCalculatorResponse {
  customer_id: number;
  mlr_id: number;
  mlr_code: string;
  color_name: string;
  stages: Stage[];
  total_chemical_cost: number;
  total_dye_cost: number;
  grand_total: number;
}

/* ───────────────────────── Order ───────────────────────── */
export interface Order {
  id?: number;
  customerId: number;
  orderNo: string;
  mlrId?: number;
  orderType?: string;
  /** Selected color master IDs (from API JSONB; may deserialize as numbers or numeric strings). */
  colorMasterIds?: number[];
  custDcNo?: string;
  fabricType?: string;
  quantity?: number;
  weight?: number;
  status?: string;
  totalCost?: number;
  costBreakdown?: any[];
  recipe?: any[];
  createdAt?: string;
  updatedAt?: string;
  enquiryId?: number;
  enquiryItemId?: number;
  quotationVersion?: number;
  parentQuotationOrderId?: number;
  /** Snapshot from Rate Calculator (read-only in UI). */
  calculatedRate?: number;
  /** Final / negotiated rate shown to customer. */
  confirmedRate?: number;
  processRouteIds?: number[];
  finishRouteIds?: number[];
  /** Per-route confirmed amounts (quotation workflow). */
  quotationRouteConfirmedRates?: Array<{
    kind: string;
    routeId: number;
    confirmedRate?: number | null;
  }>;
  quotationUpdatedBy?: number;
  purchaseOrderNumber?: string;
  inwardDcNumber?: string;
  inwardWeight?: number;
  labCardId?: number;

  // Relations
  customer?: CustomerMaster;
  mlrMaster?: MlrMaster;
  enquiryItem?: EnquiryItem;
}

/* ───────────────────────── Count Response ───────────────────────── */
export interface CountResponse {
  count: number;
}

/* ───────────────────────── Toast ───────────────────────── */
export type ToastType = 'success' | 'error' | 'info' | 'warning';

export interface ToastMessage {
  id: string;
  type: ToastType;
  message: string;
}

/* ───────────────────────── Enquiry ───────────────────────── */
export interface Enquiry {
  id?: number;
  selfService?: boolean;
  customerName?: string;
  email: string;
  phone?: string;
  priority?: number; // 0-3
  status?: number;   // 0-3
  customerMasterId?: number;
  fabricId?: number;
  lightSourceId?: number;
  assignedTo?: number;
  createdBy?: string;
  reason?: string;
  followUpDate?: string;
  remarks?: string;
  createdAt?: string;
  updatedAt?: string;
  companyName?: string;
  companyAddress?: string;
  weight?: number;
  finishingDA?: string;
  finishingGSM?: number;
  dcNo?: string;
  dcDate?: string;
  expectedDeliveryDate?: string;
  items?: EnquiryItem[];

  // Relations
  customerMaster?: CustomerMaster;
  fabric?: FabricMaster;
  lightSource?: LightSourceMaster;
  assignee?: { id: number; username: string; role: string };
}

export interface EnquiryItem {
  id?: number;
  enquiryId?: number;
  lineNo?: number;
  /** Workflow status (same codes as ENQUIRY_STATUS) */
  status?: number;
  fabricId?: number;
  colorId?: number;
  processRouteIds?: number[];
  finishRouteIds?: number[];
  pantoneCode?: string;
  weight?: number;
  lotStatus?: string;
  selectedLabCardId?: number;
  /** Populated from lab card status API for list displays */
  labCardStatus?: string | null;
  assignedTo?: number;
  createdAt?: string;
  updatedAt?: string;
  fabric?: FabricMaster;
  color?: ColorMaster;
  assignee?: { id?: number; username?: string; role?: string };
  processRoutes?: ProcessRoute[];
  finishRoutes?: FinishRoute[];
}

/** Persisted smart chart from chat assistant (live HTML via smart_charts `/render-chart`). */
export interface DashboardSavedSmartChart {
  id?: string;
  title: string;
  chartType: string;
  xKey: string;
  yKey: string;
  sqlQuery: string;
  chartThemeJson?: string;
  documentCss?: string;
  chartHtmlSnapshot?: string;
  chartPreset?: string;
  chartRenderSpecJson?: string;
  drillDownJson?: string;
  displayOrder?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Server-persisted “items per line” for Custom Dashboard saved charts and saved tables (same API row). */
export interface DashboardChartRowLayoutDto {
  chartRowLayout: number[] | null;
  /** Present after backend migration; omitted on older servers. */
  tableRowLayout?: number[] | null;
}

/** Data table the user pinned from the dashboard chat assistant. */
export interface DashboardSavedSmartTable {
  /** UUID v4 minted by the backend on `create`. See {@link DashboardSavedSmartChart.id}. */
  id?: string;
  title: string;
  sqlQuery: string;
  rowCount?: number;
  displayOrder?: number | null;
  createdAt?: string;
  updatedAt?: string;
}

/** Audit trail of saved master recipes from Rate Calculator (not quotations). */
export interface MlrRecipeHistory {
  id?: number;
  customerId: number;
  fabricId?: number;
  colorMasterId: number;
  mlrId: number;
  companyName?: string;
  fabricName?: string;
  colorName?: string;
  mlrCode?: string;
  mlrName?: string;
  recipe?: unknown[];
  costBreakdown?: unknown[];
  totalCost?: number;
  createdAt?: string;
  createdBy?: string;
}

/** Persisted Rate Calculator snapshot for an enquiry line (Save MLR). */
export interface EnquiryItemSavedMlr {
  id?: number;
  enquiryId: number;
  enquiryItemId: number;
  customerId: number;
  mlrId: number;
  recipe?: unknown[];
  costBreakdown?: unknown[];
  totalCost?: number;
  processRouteIds?: number[];
  finishRouteIds?: number[];
  createdAt?: string;
  updatedAt?: string;
}

export const ENQUIRY_PRIORITY = {
  0: 'Very Low',
  1: 'Low',
  2: 'High',
  3: 'Very High',
} as const;

/** Derived queue row (enquiry × line filtered by enquiry_item.status) */
export interface RateCalculatorQueueRow {
  enquiryId: number;
  enquiryItemId: number;
  lineNo: number | null;
  companyName: string | null;
  itemStatus: number | null;
  quantity: number | null;
  lotStatus: string | null;
  fabricName: string | null;
  colorName: string | null;
  createdBy: string | null;
  assigneeName: string | null;
  rowUpdatedAt: string | null;
  rowCreatedAt: string | null;
  labCardStatus?: string | null;
}

export interface RateCalculatorQueueListPayload {
  rows: RateCalculatorQueueRow[];
  total: number;
}

/** Quotation queue (enquiry_item.status in 5 / 6 / 7) */
export interface QuotationQueueRow {
  enquiryId: number;
  enquiryItemId: number;
  lineNo: number | null;
  companyName: string | null;
  itemStatus: number | null;
  quantity: number | null;
  lotStatus: string | null;
  fabricName: string | null;
  colorName: string | null;
  quotationOrderId: number | null;
  quotationOrderNo: string | null;
  purchaseOrderNumber?: string | null;
  productionOrderId?: number | null;
  productionOrderNo?: string | null;
  custDcNo?: string | null;
  inwardDcNumber?: string | null;
  inwardWeight?: number | null;
  usedLot?: number | null;
  remainingLot?: number | null;
  calculatedRate: number | null;
  confirmedRate: number | null;
  quotationVersion: number | null;
  processRouteIds?: number[];
  finishRouteIds?: number[];
  lineCreatedAt?: string | null;
  lineUpdatedAt?: string | null;
  labCardStatus?: string | null;
}

export interface QuotationQueueListPayload {
  rows: QuotationQueueRow[];
  total: number;
}

/** Opening Rate Calculator from queue — server-built context */
export interface CalculatorQueueContext {
  enquiryId: number;
  enquiryItemId: number;
  customerMasterId: number | null;
  customerName: string | null;
  companyName: string | null;
  enquiry: {
    id?: number;
    email?: string;
    phone?: string;
    status?: number;
    weight?: number;
    fabricId?: number;
    createdBy?: string;
    remarks?: string;
  };
  selectedItem: {
    id?: number;
    lineNo?: number | null;
    status?: number | null;
    weight?: number;
    colorId?: number | null;
    fabricId?: number | null;
    pantoneCode?: string | null;
    processRouteIds?: number[];
    finishRouteIds?: number[];
  };
  allowedColors: Array<{
    colorMasterId: number;
    colorName: string;
    colorCode?: string | null;
    isActive?: boolean;
  }>;
  allowedFabrics: Array<{
    fabricId: number;
    fabricName: string;
    isActive?: boolean;
  }>;
  mlrs: Array<{
    id: number;
    mlrCode: string;
    mlrName: string;
    colorMasterId: number;
    version?: number;
    isActive?: boolean;
  }>;
  enquiryItemsSummary: Array<{
    id?: number;
    lineNo?: number | null;
    status?: number | null;
    weight?: number;
    colorId?: number | null;
    fabricId?: number | null;
  }>;
  warnings: string[];
}

export const ENQUIRY_STATUS = {
  0: 'Open',
  1: 'Pending Review',
  2: 'On Hold',
  3: 'Forwarded to Rate Calculation',
  4: 'Rate Calculated',
  5: 'Forwarded to Quotation',
  6: 'Quotation Sent',
  7: 'Quotation Approved',
  8: 'Awaiting Lot',
  9: 'Lot Received',
  10: 'Start Production',
  11: 'Production In Progress',
  12: 'Delivered',
  13: 'Cancelled',
};

/* ───────────────────────── Lot Management ───────────────────────── */
export interface Lot {
  id?: number;
  enquiryId?: number;
  enquiryItemId?: number;
  customerId?: number;
  quotationId?: number;
  productionOrderId?: number;
  mlrId?: number;
  lotStatus: string;
  lotFrom: string;
  remarks?: string;
  inwardDcNumber?: string;
  inwardWeight?: number;
  usedLot?: number;
  handledBy?: string;
  assignedTo?: number;
  createdBy?: number;
  updatedBy?: number;
  createdAt?: string;
  updatedAt?: string;

  // Relations
  enquiry?: Enquiry;
  enquiryItem?: EnquiryItem;
  customer?: CustomerMaster;
  quotation?: Order;
  mlr?: MlrMaster;
  assignee?: { id: number; username: string; role: string };
}

export const LOT_STATUS_OPTIONS = [
  { value: 'Lot Not Received', label: 'Lot Not Received' },
  { value: 'Lot In', label: 'Lot In' },
  { value: 'Lot Out', label: 'Lot Out' },
];

export const LOT_FROM_OPTIONS = [
  { value: 'Knitting', label: 'Knitting' },
  { value: 'Spinning', label: 'Spinning' },
  { value: 'Direct', label: 'Direct' },
];

export const LOT_IN_REMARKS_OPTIONS = [
  { value: 'Lot Received With Quotation', label: 'Lot Received With Quotation' },
  { value: 'Lot Received Without Quotation', label: 'Lot Received Without Quotation' },
  { value: 'Lot Received No Rate Calculated', label: 'Lot Received No Rate Calculated' },
];
/* ───────────────────────── Batch Management ───────────────────────── */
export interface Batch {
  id?: number;
  batchId: string;
  enquiryItemId: number;
  enquiryId?: number;
  quantity: number;
  status?: string;
  remarks?: string;
  machineMasterId?: number;
  deliveryChallanNo?: string;
  orderId?: number;
  lotId?: number;
  inwardDcNumber?: string;
  createdAt?: string;
  updatedAt?: string;

  // Relations (extended for detail page)
  enquiryItem?: EnquiryItem;
  lot?: Lot; // If batch links to a lot record
}

/** Batch production workflow route progress (API + DB). */
export interface BatchRouteProgress {
  id?: number;
  batchInternalId?: number;
  enquiryId?: number;
  enquiryItemId?: number;
  quotationOrderId?: number;
  enquiryItemSavedMlrId?: number;
  routeKind?: 'process' | 'finish';
  processRouteId?: number;
  finishRouteId?: number;
  stepSequence?: number;
  status?: 'in_progress' | 'completed';
  inWeight?: number;
  outWeight?: number;
  processStartTime?: string;
  processEndTime?: string;
  attendedByUserId?: number;
  attendedByUsername?: string | null;
  mrsMatch?: boolean;
  additionalDyesColor?: boolean;
  ghsAchievable?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

export interface BatchRouteProgressUpsert {
  action: 'save' | 'complete';
  routeKind: 'process' | 'finish';
  routeId: number;
  stepSequence: number;
  enquiryId: number;
  enquiryItemId: number;
  quotationOrderId?: number;
  enquiryItemSavedMlrId?: number;
  inWeight?: number | string;
  outWeight?: number | string;
  processStartTime?: string;
  processEndTime?: string;
  attendedByUserId?: number | string;
  mrsMatch?: boolean | string;
  additionalDyesColor?: boolean | string;
  ghsAchievable?: boolean | string;
}

export interface BatchDetailedResponse extends Batch {
  enquiry?: Enquiry;
  quotation?: Order;
  mlrRecipe?: EnquiryItemSavedMlr;
  lotDetails?: Lot;
  processRoutesData?: ProcessRoute[];
  finishRoutesData?: FinishRoute[];
  machineMaster?: MachineMaster;
  productionOrder?: Order;
}

/* ───────────────────────── Lab Card ───────────────────────── */
export type LabCardStatus =
  | 'Draft'
  | 'Under Review'
  | 'Selected'
  | 'Rejected'
  | 'Hold';

export interface LabCard {
  id?: number;
  labCardNo: string;
  enquiryId: number;
  enquiryItemId: number;
  enquirySubRef: string;
  mlrId?: number;
  mlrCode?: string;
  customerName?: string;
  customerAddress?: string;
  poNo?: string;
  dcNo?: string;
  dcDate?: string;
  fabric?: string;
  color?: string;
  sampleImageUrl?: string;
  observation?: string;
  approvedBy?: string;
  approvalDate?: string;
  selectedBy?: string;
  selectedAt?: string;
  signatureImageUrl?: string;
  status?: LabCardStatus;
  createdAt?: string;
  updatedAt?: string;
}

export const LAB_CARD_STATUS_OPTIONS: LabCardStatus[] = [
  'Draft',
  'Under Review',
  'Selected',
  'Rejected',
  'Hold',
];

export const LAB_CARD_LOCK_MESSAGE =
  'This Enquiry Sub ID has an approved Lab Card and is locked for further Rate Calculations.';

export function labCardStatusBadgeClass(status?: string | null): string {
  switch (status) {
    case 'Selected':
      return 'badge-success';
    case 'Under Review':
      return 'badge-warning';
    case 'Rejected':
      return 'badge-error';
    case 'Hold':
      return 'badge-pending';
    case 'Draft':
    default:
      return 'badge-info';
  }
}

export const LAB_CARD_APPROVED_BY_OPTIONS = [
  'Admin',
  'Lab Manager',
  'Production Manager',
] as const;

