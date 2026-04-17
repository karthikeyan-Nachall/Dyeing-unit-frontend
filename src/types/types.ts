/* ───────────────────────── Customer Master ───────────────────────── */
export interface CustomerMaster {
  customerId?: number;
  customerName: string;
  contactPerson?: string;
  phone?: string;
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
