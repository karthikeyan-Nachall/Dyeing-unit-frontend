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
} from '../types/types';

/* ───────────── Axios Instance ───────────── */
const api = axios.create({
  baseURL : `${window.location.origin}`,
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
function createCrudService<T>(basePath: string) {
  return {
    getAll: async (filter?: object): Promise<T[]> => {
      const params = filter ? { filter: JSON.stringify(filter) } : {};
      const { data } = await api.get<T[]>(basePath, { params });
      return data;
    },

    getById: async (id: number, filter?: object): Promise<T> => {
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

    update: async (id: number, body: Partial<T>): Promise<void> => {
      await api.put(`${basePath}/${id}`, body);
    },

    patch: async (id: number, body: Partial<T>): Promise<void> => {
      await api.patch(`${basePath}/${id}`, body);
    },

    delete: async (id: number): Promise<void> => {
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
export const chemicalUsageService = createCrudService<ChemicalUsage>('/api/chemical-usages');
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

export default api;
