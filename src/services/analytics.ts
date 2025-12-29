import { API_BASE_URL } from '@/lib/constants'

export interface DailyWeightStats {
  dayShiftWeight: number;
  nightShiftWeight: number;
  totalWeight: number;
  entryCount: number;
}

export interface WeeklyWeightStats {
  totalWeight: number;
  entryCount: number;
  dailyBreakdown: Record<string, {
    total: number;
    dayShift: number;
    nightShift: number;
    count: number;
  }>;
}

export interface ProcessDistribution {
  process: string;
  count: number;
  totalWeight: number;
  percentage: number;
}

export interface CustomerDistribution {
  customer: string;
  count: number;
  monthCount: number;
  percentage: number;
}

export interface ColorDistribution {
  color: string;
  count: number;
  totalWeight: number;
  percentage: number;
}

export interface MachineUtilization {
  machine: string;
  totalWeight: number;
  totalRunningTime: number;
  totalIdleTime: number;
  utilizationPercentage: number;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
  date?: string;
  startDate?: string;
  endDate?: string;
}

/**
 * Fetch daily weight statistics for a specific date
 */
export const fetchDailyWeight = async (date: string): Promise<DailyWeightStats> => {
  try {
    const response = await fetch(`${API_BASE_URL}/analytics/daily-weight?date=${date}`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DailyWeightStats> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch daily weight');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching daily weight:', error);
    throw error;
  }
};

/**
 * Fetch weekly weight statistics starting from a date
 */
export const fetchWeeklyWeight = async (startDate: string): Promise<WeeklyWeightStats> => {
  try {
    const response = await fetch(`${API_BASE_URL}/analytics/weekly-weight?startDate=${startDate}`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<WeeklyWeightStats> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch weekly weight');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching weekly weight:', error);
    throw error;
  }
};

/**
 * Fetch weight statistics for a date range
 */
export const fetchDateRangeWeight = async (
  startDate: string,
  endDate: string
): Promise<DailyWeightStats> => {
  try {
    const response = await fetch(
      `${API_BASE_URL}/analytics/date-range-weight?startDate=${startDate}&endDate=${endDate}`
    );
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DailyWeightStats> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch date range weight');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching date range weight:', error);
    throw error;
  }
};

/**
 * Fetch process distribution statistics
 * @param months Optional array of months in YYYY-MM format to filter by
 */
export const fetchProcessDistribution = async (months?: string[]): Promise<ProcessDistribution[]> => {
  try {
    let url = `${API_BASE_URL}/analytics/process-distribution`;
    if (months && months.length > 0) {
      url += `?months=${months.join(',')}`;
    }
    
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<ProcessDistribution[]> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch process distribution');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching process distribution:', error);
    throw error;
  }
};

/**
 * Fetch customer distribution statistics by month
 * @param months Optional array of months in YYYY-MM format to filter by
 */
export const fetchCustomerDistribution = async (months?: string[]): Promise<CustomerDistribution[]> => {
  try {
    let url = `${API_BASE_URL}/analytics/customer-distribution`;
    if (months && months.length > 0) {
      url += `?months=${months.join(',')}`;
    }
    
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<CustomerDistribution[]> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch customer distribution');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching customer distribution:', error);
    throw error;
  }
};

/**
 * Fetch machine utilization statistics
 * @param months Optional array of months in YYYY-MM format to filter by
 */
export const fetchMachineUtilization = async (months?: string[]): Promise<MachineUtilization[]> => {
  try {
    let url = `${API_BASE_URL}/analytics/machine-utilization`;
    if (months && months.length > 0) {
      url += `?months=${months.join(',')}`;
    }
    
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<MachineUtilization[]> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch machine utilization');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching machine utilization:', error);
    throw error;
  }
};

export interface ShiftDistribution {
  date: string;
  totalEntries: number;
  dayShift: {
    count: number;
    percentage: number;
  };
  nightShift: {
    count: number;
    percentage: number;
  };
}

/**
 * Fetch color distribution statistics by month
 * @param months Optional array of months in YYYY-MM format to filter by
 */
export const fetchColorDistribution = async (months?: string[]): Promise<ColorDistribution[]> => {
  try {
    let url = `${API_BASE_URL}/analytics/color-distribution`;
    if (months && months.length > 0) {
      url += `?months=${months.join(',')}`;
    }
    
    console.log('[Analytics] Fetching color distribution from:', url);
    const response = await fetch(url);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<ColorDistribution[]> = await response.json();
    console.log('[Analytics] Color distribution response:', result);
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch color distribution');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching color distribution:', error);
    throw error;
  }
};

/**
 * Fetch shift distribution (day vs night) for a specific date
 */
export const fetchShiftDistribution = async (date: string): Promise<ShiftDistribution> => {
  try {
    const response = await fetch(`${API_BASE_URL}/analytics/shift-distribution?date=${date}`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<ShiftDistribution> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch shift distribution');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching shift distribution:', error);
    throw error;
  }
};

