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
  CountResponse,
  Order,
  FabricMaster,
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
} from '../types/types';

/* ───────────── Axios Instance ───────────── */
const api = axios.create({
  // baseURL: `${window.location.origin}`,
  baseURL: import.meta.env.VITE_API_BASE_URL || "http://localhost:3001",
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

/* ───────────── Generic CRUD Factory ───────────── */
function createCrudService<T, Id extends string | number = number>(basePath: string) {
  return {
    getAll: async (filter?: object): Promise<T[]> => {
      const params = filter ? { filter: JSON.stringify(filter) } : {};
      const { data } = await api.get<T[]>(basePath, { params });
      return data;
    },

    getById: async (id: Id, filter?: object): Promise<T> => {
      const params = filter ? { filter: JSON.stringify(filter) } : {};
      const { data } = await api.get<T>(`${basePath}/${id}`, { params });
      return data;
    },

    count: async (where?: object): Promise<number> => {
      const params = where ? { where: JSON.stringify(where) } : {};
      const { data } = await api.get<CountResponse>(`${basePath}/count`, { params });
      return data.count;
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
export const lightSourceService = createCrudService<LightSourceMaster>('/api/light-source-masters');
export const chemicalUsageService = createCrudService<ChemicalUsage>('/api/chemical-usages');
export const processRouteService = createCrudService<ProcessRoute>('/api/process-routes');
export const finishRouteService = createCrudService<FinishRoute>('/api/finish-routes');
export const lotService = createCrudService<Lot>('/api/lots');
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
  }): Promise<Order> => {
    const { data } = await api.post<Order>('/api/orders/create-quotation', payload);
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
    body: { lotStatus: string },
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
  create: async (body: { enquiryItemId: number; quantity: number; remarks?: string }) => {
    const { data } = await api.post(`/api/batches`, body);
    return data;
  },
  update: async (id: number, body: any) => {
    await api.patch(`/api/batches/${id}`, body);
  },
  delete: async (id: number) => {
    await api.delete(`/api/batches/${id}`);
  },
  listByBatchId: async (batchId: string) => {
    const { data } = await api.get(`/api/batches`, {
      params: { filter: JSON.stringify({ where: { batchId } }) }
    });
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

    // 4. Get Quotation (Order)
    const { data: orders } = await api.get('/api/orders', {
      params: { filter: JSON.stringify({ where: { enquiryItemId: batch.enquiryItemId } }) }
    });
    const quotation = orders.length > 0 ? orders[0] : null;

    // 5. Get Lot details
    const { data: lots } = await api.get('/api/lots', {
      params: { filter: JSON.stringify({ where: { enquiryItemId: batch.enquiryItemId } }) }
    });
    const lotDetails = lots.length > 0 ? lots[0] : null;

    // 6. Get Saved MLR (Recipe)
    const mlrRecipe = await enquiryService.getSavedMlr(enquiryItem.enquiryId, batch.enquiryItemId);

    // 7. Get Routes
    const [allProcess, allFinish] = await Promise.all([
      processRouteService.getAll(),
      finishRouteService.getAll()
    ]);

    return {
      ...batch,
      enquiryItem,
      enquiry,
      quotation,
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

export default api;
