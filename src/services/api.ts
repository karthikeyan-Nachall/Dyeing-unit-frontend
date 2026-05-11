import axios from 'axios';


import type {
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
  ProcessRoute,
  FinishRoute,
  DashboardSavedSmartChart,
  DashboardSavedSmartTable,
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
export const orderService = {

  ...createCrudService<Order>('/api/orders'),
  createQuotation: async (payload: {
    customerId: number;
    colorMasterIds: number[];
    mlrId: number;
    totalCost: number;
    costBreakdown: any[];
    recipe: any[];
  }): Promise<Order> => {
    const { data } = await api.post<Order>('/api/orders/create-quotation', payload);
    return data;
  }
};

/* ───────────── Rate Calculator ───────────── */
export const rateCalculatorService = {
  calculate: async (params: RateCalculatorRequest): Promise<RateCalculatorResponse> => {
    const { data } = await api.post<RateCalculatorResponse>('/api/rate-calculator', params);
    return data;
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
  // Add any custom enquiry methods here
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
