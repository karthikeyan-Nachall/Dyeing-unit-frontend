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

  // Relations
  customer?: CustomerMaster;
  mlrMaster?: MlrMaster;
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
  fabricId?: number;
  colorId?: number;
  processRouteIds?: number[];
  finishRouteIds?: number[];
  pantoneCode?: string;
  weight?: number;
  fabric?: FabricMaster;
  color?: ColorMaster;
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

export const ENQUIRY_PRIORITY = {
  0: 'Very Low',
  1: 'Low',
  2: 'High',
  3: 'Very High',
} as const;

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
  10: 'Production In Progress',
  11: 'Delivered',
  12: 'Cancelled',
} as const;

