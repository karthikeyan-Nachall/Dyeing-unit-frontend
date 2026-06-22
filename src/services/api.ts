import axios from 'axios';
import type {
  BatchRouteProgress,
  BatchRouteProgressUpsert,
  CustomerMaster,
  ChemicalMaster,
  DyeMaster,
  BrandMaster,
  ColorMaster,
  MlrMaster,
  ProcessStageMaster,
  ChemicalUsage,
  RateCalculatorRequest,
  RateCalculatorResponse,
  Order,
  FabricMaster,
  MachineMaster,
  LightSourceMaster,
  Enquiry,
  EnquiryItem,
  EnquiryItemSavedMlr,
  MlrRecipeHistory,
  ProcessRoute,
  FinishRoute,
  DashboardSavedSmartChart,
  DashboardChartRowLayoutDto,
  DashboardSavedSmartTable,
  RateCalculatorQueueListPayload,
  CalculatorQueueContext,
  QuotationQueueListPayload,
  Lot,
  LabCard,
} from '../types/types';

/* ───────────── Axios Instance ───────────── */
const api = axios.create({
  // baseURL: `${window.location.origin}`,
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3000",
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('dyeing_token');
  if (token && config.headers) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    if (error.response && error.response.status === 401) {
      localStorage.removeItem('dyeing_token');
      localStorage.removeItem('dyeing_user');
      window.location.href = '/login';
    }
    // Return the original error so components can access error.response.data
    return Promise.reject(error);
  }
);

/* ───────────── Response normalizers ───────────── */
function normalizeListPayload<T>(payload: unknown): T[] {
  if (Array.isArray(payload)) return payload;
  if (!payload || typeof payload !== 'object') return [];
  const p = payload as { success?: boolean; data?: unknown };
  if (Array.isArray(p.data)) return p.data as T[];
  console.warn(`[api] Unexpected list response shape:`, payload);
  return [];
}

function normalizeCountPayload(payload: unknown): number {
  if (typeof payload === 'number') return payload;
  if (!payload || typeof payload !== 'object') return 0;
  const p = payload as { count?: number };
  return typeof p.count === 'number' ? p.count : 0;
}

/* ───────────── Generic CRUD Factory ───────────── */
function createCrudService<T, Id extends string | number = number>(basePath: string) {
  return {
    getAll: async (filter?: object): Promise<T[]> => {
      const params = filter ? { filter: JSON.stringify(filter) } : {};
      const { data } = await api.get<unknown>(basePath, { params });
      return normalizeListPayload<T>(data);
    },

    getById: async (id: Id, filter?: object): Promise<T> => {
      const params = filter ? { filter: JSON.stringify(filter) } : {};
      const { data } = await api.get<T>(`${basePath}/${id}`, { params });
      return data;
    },

    count: async (where?: object): Promise<number> => {
      const params = where ? { where: JSON.stringify(where) } : {};
      const { data } = await api.get<unknown>(`${basePath}/count`, { params });
      return normalizeCountPayload(data);
    },

    create: async (body: Partial<T>): Promise<T> => {
      const { data } = await api.post<T>(basePath, body);
      return data;
    },

    update: async (id: Id, body: Partial<T>): Promise<void> => {
      await api.put(`${basePath}/${id}`, body);
    },

    patch: async (id: Id, body: Partial<T>): Promise<void> => {
      await api.patch(`${basePath}/${id}`, body);
    },

    delete: async (id: Id): Promise<void> => {
      await api.delete(`${basePath}/${id}`);
    },
  };
}

/* ───────────── Service Exports ───────────── */
export const customerService = createCrudService<CustomerMaster>('/api/customer-masters');
export const chemicalService = createCrudService<ChemicalMaster>('/api/chemical-masters');
export const dyeService = createCrudService<DyeMaster>('/api/dye-masters');
export const brandService = createCrudService<BrandMaster>('/api/brand-masters');
export const colorService = createCrudService<ColorMaster>('/api/color-masters');
export const mlrService = createCrudService<MlrMaster>('/api/mlr-masters');
export const processStageService = createCrudService<ProcessStageMaster>('/api/process-stage-masters');
export const fabricService = createCrudService<FabricMaster>('/api/fabric-masters');
export const machineService = createCrudService<MachineMaster>('/api/machine-masters');
export const lightSourceService = createCrudService<LightSourceMaster>('/api/light-source-masters');
export const chemicalUsageService = createCrudService<ChemicalUsage>('/api/chemical-usages');
export const processRouteService = createCrudService<ProcessRoute>('/api/process-routes');
export const finishRouteService = createCrudService<FinishRoute>('/api/finish-routes');
export const lotService = {
  ...createCrudService<Lot>('/api/lots'),
  mapProductionOrder: async (
    lotId: number,
    body: { productionOrderId: number; enquiryId?: number; enquiryItemId?: number },
  ): Promise<Lot> => {
    const { data } = await api.patch<Lot>(`/api/lots/${lotId}/map-production-order`, body);
    return data;
  },
};
export const enquiryItemService = createCrudService<EnquiryItem>('/api/enquiry-items');

export const mlrRecipeHistoryService = {
  create: async (body: {
    customerId: number;
    fabricId?: number;
    colorMasterId: number;
    mlrId: number;
    companyName?: string;
    fabricName?: string;
    colorName?: string;
    mlrCode?: string;
    recipe: unknown[];
    costBreakdown?: unknown[];
    totalCost?: number;
  }): Promise<MlrRecipeHistory> => {
    const { data } = await api.post<MlrRecipeHistory>('/api/mlr-recipe-history', body);
    return data;
  },
  getAll: async (filter?: object): Promise<MlrRecipeHistory[]> => {
    const params = filter ? { filter: JSON.stringify(filter) } : {};
    const { data } = await api.get<MlrRecipeHistory[]>('/api/mlr-recipe-history', { params });
    return data;
  },
  getById: async (id: number): Promise<MlrRecipeHistory> => {
    const { data } = await api.get<MlrRecipeHistory>(`/api/mlr-recipe-history/${id}`);
    return data;
  },
};
export const orderService = {

  ...createCrudService<Order>('/api/orders'),
  createQuotation: async (payload: {
    customerId: number;
    colorMasterIds: number[];
    mlrId: number;
    totalCost: number;
    costBreakdown: any[];
    recipe: any[];
    enquiryId?: number;
    enquiryItemId?: number;
    calculatedRate?: number;
    confirmedRate?: number;
    processRouteIds?: number[];
    finishRouteIds?: number[];
    quotationRouteConfirmedRates?: Array<{
      kind: string;
      routeId: number;
      confirmedRate?: number | null;
    }>;
    purchaseOrderNumber?: string;
    labCardId?: number;
  }): Promise<Order> => {
    const { data } = await api.post<Order>('/api/orders/create-quotation', payload);
    return data;
  },

  convertFromQuotation: async (
    enquiryId: number,
    enquiryItemId: number,
  ): Promise<Order> => {
    const { data } = await api.post<Order>('/api/orders/convert-from-quotation', {
      enquiryId,
      enquiryItemId,
    });
    return data;
  },

  patchQuotationFields: async (
    orderId: number,
    body: {
      confirmedRate?: number;
      processRouteIds?: number[];
      finishRouteIds?: number[];
      quotationRouteConfirmedRates?: Array<{
        kind: string;
        routeId: number;
        confirmedRate?: number | null;
      }>;
      mlrId?: number;
      recipe?: unknown[];
      costBreakdown?: unknown[];
      totalCost?: number;
      calculatedRate?: number;
      colorMasterIds?: number[];
      purchaseOrderNumber?: string;
      labCardId?: number;
      forceNewVersion?: boolean;
    },
  ): Promise<Order> => {
    const { data } = await api.patch<Order>(`/api/orders/${orderId}/quotation-fields`, body);
    return data;
  },
};

/* ───────────── Rate Calculator ───────────── */
export const rateCalculatorService = {
  calculate: async (params: RateCalculatorRequest): Promise<RateCalculatorResponse> => {
    const { data } = await api.post<RateCalculatorResponse>('/api/rate-calculator', params);
    return data;
  },
};

export const quotationQueueService = {
  list: async (params: {
    skip?: number;
    limit?: number;
    search?: string;
    lotStatus?: string;
    /** 5 = Forwarded to Quotation, 6 = Sent, 7 = Approved */
    itemStatus: number;
    sortOrder?: 'ASC' | 'DESC';
    enquiryId?: number;
    enquiryItemId?: number;
  }): Promise<QuotationQueueListPayload> => {
    const { data } = await api.get<{ success: boolean; data: QuotationQueueListPayload }>(
      '/api/quotation-queue',
      { params },
    );
    return data.data;
  },

  listVersions: async (enquiryItemId: number): Promise<Order[]> => {
    const { data } = await api.get<{ success: boolean; data: Order[] }>(
      `/api/quotation-queue/versions/${enquiryItemId}`,
    );
    return data.data;
  },
};

export const rateCalculatorQueueService = {
  list: async (params?: {
    skip?: number;
    limit?: number;
    search?: string;
    /** enquiry_item.lot_status */
    lotStatus?: string;
    /** enquiry_item.status (e.g. 3, 4) */
    itemStatus?: number;
    sortOrder?: 'ASC' | 'DESC';
  }): Promise<RateCalculatorQueueListPayload> => {
    const { data } = await api.get<{ success: boolean; data: RateCalculatorQueueListPayload }>(
      '/api/rate-calculator-queue',
      { params },
    );
    return data.data;
  },

  getCalculatorContext: async (
    enquiryId: number,
    enquiryItemId: number,
  ): Promise<CalculatorQueueContext> => {
    const { data } = await api.get<{ success: boolean; data: CalculatorQueueContext }>(
      '/api/rate-calculator-queue/context',
      { params: { enquiryId, enquiryItemId } },
    );
    return data.data;
  },
};

/* ───────────── RBAC Service ───────────── */
export const rbacService = {
  getRoles: async (): Promise<any> => {
    const { data } = await api.get('/api/roles');
    return data;
  },
  createRole: async (body: { name: string; description?: string }): Promise<any> => {
    const { data } = await api.post('/api/roles', body);
    return data;
  },
  updateRole: async (id: number, body: { name?: string; description?: string }): Promise<any> => {
    const { data } = await api.put(`/api/roles/${id}`, body);
    return data;
  },
  deleteRole: async (id: number): Promise<any> => {
    const { data } = await api.delete(`/api/roles/${id}`);
    return data;
  },
  getRolePermissions: async (id: number): Promise<any> => {
    const { data } = await api.get(`/api/roles/${id}/permissions`);
    return data;
  },
  updateRolePermissions: async (
    id: number,
    modules: Array<{ module: string; permissions: Record<string, boolean> }>
  ): Promise<any> => {
    const { data } = await api.put(`/api/roles/${id}/permissions`, { modules });
    return data;
  },
  getModules: async (): Promise<any> => {
    const { data } = await api.get('/api/permissions/modules');
    return data;
  },
};

/* ───────────── User Service ───────────── */
export const userService = {
  getAssignable: async (): Promise<any> => {
    const { data } = await api.get('/api/users/assignable');
    return data;
  },
};

/* ───────────── Enquiry Service ───────────── */
export const enquiryService = {
  ...createCrudService<Enquiry>('/api/enquiries'),
  patchItemLotStatus: async (
    enquiryId: number,
    itemId: number,
    body: { lotStatus: string; inwardDcNumber?: string; inwardWeight?: number },
  ): Promise<void> => {
    await api.patch(`/api/enquiries/${enquiryId}/items/${itemId}/lot-status`, body);
  },
  patchItemStatus: async (
    enquiryId: number,
    itemId: number,
    body: { status: number },
  ): Promise<void> => {
    await api.patch(`/api/enquiries/${enquiryId}/items/${itemId}/status`, body);
  },
  getItemStatusCounts: async (): Promise<{ counts: Record<string, number> }> => {
    const { data } = await api.get<{ counts: Record<string, number> }>(
      '/api/enquiries/item-status-counts',
    );
    return data;
  },
  getSavedMlr: async (
    enquiryId: number,
    itemId: number,
  ): Promise<EnquiryItemSavedMlr | null> => {
    try {
      const { data } = await api.get<EnquiryItemSavedMlr>(
        `/api/enquiries/${enquiryId}/items/${itemId}/saved-mlr`,
      );
      return data;
    } catch (e: unknown) {
      if (axios.isAxiosError(e) && e.response?.status === 404) {
        return null;
      }
      throw e;
    }
  },
  putSavedMlr: async (
    enquiryId: number,
    itemId: number,
    body: {
      customerId: number;
      mlrId: number;
      recipe: unknown[];
      costBreakdown?: unknown[];
      totalCost?: number;
      processRouteIds?: number[];
      finishRouteIds?: number[];
    },
  ): Promise<EnquiryItemSavedMlr> => {
    const { data } = await api.put<EnquiryItemSavedMlr>(
      `/api/enquiries/${enquiryId}/items/${itemId}/saved-mlr`,
      body,
    );
    return data;
  },
};

export const batchRouteProgressService = {
  list: async (batchInternalId: number): Promise<BatchRouteProgress[]> => {
    const { data } = await api.get<{ progress: BatchRouteProgress[] }>(
      `/api/batches/${batchInternalId}/route-progress`,
    );
    return data.progress ?? [];
  },
  upsert: async (
    batchInternalId: number,
    body: BatchRouteProgressUpsert,
  ): Promise<BatchRouteProgress> => {
    const { data } = await api.post<BatchRouteProgress>(
      `/api/batches/${batchInternalId}/route-progress`,
      body,
    );
    return data;
  },
};

export const batchService = {
  list: async (enquiryItemId: number) => {
    const { data } = await api.get(`/api/batches`, {
      params: { filter: JSON.stringify({ where: { enquiryItemId } }) }
    });
    return data;
  },
  create: async (body: {
    enquiryItemId: number;
    quantity: number;
    remarks?: string;
    machineMasterId?: number;
  }) => {
    const { data } = await api.post(`/api/batches`, body);
    return data;
  },
  update: async (id: number, body: any) => {
    await api.patch(`/api/batches/${id}`, body);
  },
  delete: async (id: number) => {
    await api.delete(`/api/batches/${id}`);
  },
  getMachineLoad: async (
    machineMasterId: number,
    fabricName?: string | null,
  ): Promise<{ loadKg: number }> => {
    const { data } = await api.get<{ loadKg: number }>('/api/batches/machine-load', {
      params: { machineMasterId, fabricName: fabricName ?? undefined },
    });
    return data;
  },
  listByBatchId: async (batchId: string) => {
    const { data } = await api.get(`/api/batches`, {
      params: { filter: JSON.stringify({ where: { batchId } }) }
    });
    return data;
  },
  listSummaries: async (enquiryItemId: number) => {
    const { data } = await api.get<{ success: boolean; data: unknown[] }>(
      `/api/batches/summary/line/${enquiryItemId}`,
    );
    return data.data ?? [];
  },
  moveToDelivery: async (batchInternalId: number) => {
    const { data } = await api.post(`/api/batches/${batchInternalId}/move-to-delivery`, {});
    return data;
  },
  markDelivered: async (batchInternalId: number) => {
    const { data } = await api.post(`/api/batches/${batchInternalId}/mark-delivered`, {});
    return data;
  },
  getComprehensiveDetails: async (batchId: string) => {
    // 1. Get Batch
    const { data: batches } = await api.get(`/api/batches`, {
      params: { filter: JSON.stringify({ where: { batchId } }) }
    });
    if (batches.length === 0) throw new Error('Batch not found');
    const batch = batches[0];

    // 2. Get Enquiry Item
    const enquiryItem = await enquiryItemService.getById(batch.enquiryItemId, {
      include: [{ relation: 'fabric' }, { relation: 'color' }, { relation: 'assignee' }]
    });
    
    // 3. Get Enquiry
    const enquiry = await enquiryService.getById(enquiryItem.enquiryId);

    // 4. Get orders (quotation + production)
    const { data: orders } = await api.get('/api/orders', {
      params: {
        filter: JSON.stringify({
          where: { enquiryItemId: batch.enquiryItemId },
          order: ['id DESC'],
        }),
      },
    });
    const orderList = Array.isArray(orders) ? orders : [];
    const quotation =
      orderList.find((o: { orderType?: string }) => o.orderType === 'QUOTATION') ?? null;
    const productionOrder =
      orderList.find((o: { orderType?: string }) => o.orderType === 'ORDER') ?? null;

    // 5. Machine assigned to batch
    let machineMaster = null;
    if (batch.machineMasterId) {
      try {
        machineMaster = await machineService.getById(batch.machineMasterId);
      } catch {
        machineMaster = null;
      }
    }

    // 6. Get Lot details
    const { data: lots } = await api.get('/api/lots', {
      params: { filter: JSON.stringify({ where: { enquiryItemId: batch.enquiryItemId } }) }
    });
    const lotDetails = lots.length > 0 ? lots[0] : null;

    // 7. Get Saved MLR (Recipe)
    const mlrRecipe = await enquiryService.getSavedMlr(enquiryItem.enquiryId, batch.enquiryItemId);

    // 8. Get Routes
    const [allProcess, allFinish] = await Promise.all([
      processRouteService.getAll(),
      finishRouteService.getAll()
    ]);

    return {
      ...batch,
      enquiryItem,
      enquiry,
      quotation,
      productionOrder,
      machineMaster,
      lotDetails,
      mlrRecipe,
      processRoutesData: allProcess,
      finishRoutesData: allFinish
    };
  }
};

export const dashboardSavedSmartChartsService = {
  ...createCrudService<DashboardSavedSmartChart, string>(
    '/api/dashboard-saved-smart-charts',
  ),
  /** Persist a manual rearrangement: backend assigns sequential displayOrder by array index. */
  reorder: async (orderedIds: string[]): Promise<void> => {
    await api.post('/api/dashboard-saved-smart-charts/reorder', { orderedIds });
  },
};

export const dashboardChartRowLayoutService = {
  get: async (): Promise<DashboardChartRowLayoutDto> => {
    const { data } = await api.get<DashboardChartRowLayoutDto>(
      '/api/dashboard-chart-row-layout',
    );
    return data;
  },
  /** Omitted keys are left unchanged on the server. */
  put: async (body: {
    chartRowLayout?: number[] | null;
    tableRowLayout?: number[] | null;
  }): Promise<void> => {
    await api.put('/api/dashboard-chart-row-layout', body);
  },
};

export const dashboardSavedSmartTablesService = {
  ...createCrudService<DashboardSavedSmartTable, string>(
    '/api/dashboard-saved-smart-tables',
  ),
  /** Persist a manual rearrangement: backend assigns sequential displayOrder by array index. */
  reorder: async (orderedIds: string[]): Promise<void> => {
    await api.post('/api/dashboard-saved-smart-tables/reorder', { orderedIds });
  },
};

export const labCardService = {
  ...createCrudService<LabCard>('/api/lab-cards'),

  createFromContext: async (body: {
    enquiryId: number;
    enquiryItemId: number;
    mlrId?: number;
  }): Promise<LabCard> => {
    const { data } = await api.post<LabCard>('/api/lab-cards/create-from-context', body);
    return data;
  },

  uploadImage: async (body: {
    dataUrl: string;
    kind: 'sample' | 'signature';
    labCardId?: number;
  }): Promise<{ url: string }> => {
    const { data } = await api.post<{ url: string }>('/api/lab-cards/upload-image', body);
    return data;
  },

  approveForLine: async (
    id: number,
    body?: { approvedBy?: string; approvalDate?: string; selectedBy?: string },
  ): Promise<LabCard> => {
    const { data } = await api.post<LabCard>(`/api/lab-cards/${id}/approve-for-line`, body ?? {});
    return data;
  },

  selectForLine: async (id: number, body?: { selectedBy?: string }): Promise<LabCard> => {
    const { data } = await api.post<LabCard>(`/api/lab-cards/${id}/select`, body ?? {});
    return data;
  },

  deselectForLine: async (id: number): Promise<LabCard> => {
    const { data } = await api.post<LabCard>(`/api/lab-cards/${id}/deselect`, {});
    return data;
  },

  moveToQuotation: async (
    id: number,
  ): Promise<{ order: Order; enquiryId: number; enquiryItemId: number }> => {
    const { data } = await api.post<{ order: Order; enquiryId: number; enquiryItemId: number }>(
      `/api/lab-cards/${id}/move-to-quotation`,
      {},
    );
    return data;
  },

  getLineLock: async (
    enquiryItemId: number,
  ): Promise<{
    locked: boolean;
    selectedLabCardId: number | null;
    labCardStatus: string | null;
    message: string | null;
  }> => {
    const { data } = await api.get(`/api/lab-cards/line-lock/${enquiryItemId}`);
    return data;
  },

  getStatusMap: async (enquiryItemIds: number[]): Promise<Record<number, string | null>> => {
    const { data } = await api.post<Record<number, string | null>>('/api/lab-cards/status-map', {
      enquiryItemIds,
    });
    return data;
  },
};

export const deliveryService = {
  getContext: async (enquiryId: number, enquiryItemId: number) => {
    const { data } = await api.get<{ success: boolean; data: import('../utils/deliveryInvoiceExport').DeliveryContext }>(
      '/api/delivery/context',
      { params: { enquiryId, enquiryItemId } },
    );
    return data.data;
  },
  listBatches: async (enquiryId?: number, enquiryItemId?: number) => {
    const { data } = await api.get<{ success: boolean; data: unknown[] }>('/api/delivery/batches', {
      params: { enquiryId, enquiryItemId },
    });
    return data.data ?? [];
  },
  generateInvoice: async (enquiryId: number, enquiryItemId: number) => {
    const { data } = await api.post<{
      success: boolean;
      data: { invoiceNo?: string; id?: number; createdAt?: string };
      context: import('../utils/deliveryInvoiceExport').DeliveryContext;
    }>('/api/delivery/invoices', { enquiryId, enquiryItemId });
    return data;
  },
};

export const reportsWorkflowService = {
  getMachineUsage: async () => {
    const { data } = await api.get<{ success: boolean; data: Array<{
      machineMasterId: number;
      machineCode: string;
      machineName: string;
      batchCount: number;
      totalHours: number;
      totalKg: number;
    }> }>('/api/reports/machine-usage');
    return data.data ?? [];
  },
  getLineBundle: async (enquiryId: number, enquiryItemId: number) => {
    const { data } = await api.get<{ success: boolean; data: unknown }>(
      `/api/reports/line/${enquiryId}/${enquiryItemId}`,
    );
    return data.data;
  },
};

export default api;
