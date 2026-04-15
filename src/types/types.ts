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
  labMasters?: LabMaster[];
}

/* ───────────────────────── Lab Master ───────────────────────── */
export interface LabMaster {
  labMasterId?: number;
  labName: string;
  labCode?: string;
  description?: string;
  isActive?: boolean;
  colorMasterId?: number;
  colorMaster?: ColorMaster;
  processStages?: ProcessStageMaster[];
}

/* ───────────────────────── Process Stage Master ───────────────────────── */
export interface ProcessStageMaster {
  stageId?: number;
  labMasterId: number;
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
  labMasterId?: number;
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
  lab_master_id?: number;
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
  lab_master_id: number;
  lab_name: string;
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
  labMasterId: number;
  /** Selected color master IDs (from API JSONB; may deserialize as numbers or numeric strings). */
  colorMasterIds?: number[];
  custDcNo?: string;
  fabricType?: string;
  quantity?: number;
  weight?: number;
  status?: string;
  createdAt?: string;

  // Relations
  customer?: CustomerMaster;
  labMaster?: LabMaster;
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
