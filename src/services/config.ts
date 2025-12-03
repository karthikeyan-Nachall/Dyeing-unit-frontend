import { API_BASE_URL } from '@/lib/constants';

export interface ConfigOption {
  id: number;
  configType: string;
  optionValue: string;
  isActive: boolean;
  displayOrder: number;
  createdAt: string;
  updatedAt: string;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: string;
}

/**
 * Fetch all config options for a specific type
 */
export const fetchConfigByType = async (type: string): Promise<ConfigOption[]> => {
  try {
    const response = await fetch(`${API_BASE_URL}/config/${type}`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<ConfigOption[]> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch config options');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching config options:', error);
    throw error;
  }
};

/**
 * Fetch all config options grouped by type
 */
export const fetchAllConfig = async (): Promise<Record<string, ConfigOption[]>> => {
  try {
    const response = await fetch(`${API_BASE_URL}/config`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<Record<string, ConfigOption[]>> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch config options');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching all config options:', error);
    throw error;
  }
};

/**
 * Create a new config option
 */
export const createConfigOption = async (
  configType: string,
  optionValue: string
): Promise<ConfigOption> => {
  try {
    const response = await fetch(`${API_BASE_URL}/config`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ configType, optionValue }),
    });
    
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.message || `HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<ConfigOption> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to create config option');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error creating config option:', error);
    throw error;
  }
};

/**
 * Update a config option
 */
export const updateConfigOption = async (
  id: number,
  updates: { optionValue?: string; displayOrder?: number }
): Promise<ConfigOption> => {
  try {
    const response = await fetch(`${API_BASE_URL}/config/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(updates),
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<ConfigOption> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to update config option');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error updating config option:', error);
    throw error;
  }
};

/**
 * Delete a config option
 */
export const deleteConfigOption = async (id: number): Promise<void> => {
  try {
    const response = await fetch(`${API_BASE_URL}/config/${id}`, {
      method: 'DELETE',
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<void> = await response.json();
    
    if (!result.success) {
      throw new Error(result.message || 'Failed to delete config option');
    }
  } catch (error) {
    console.error('Error deleting config option:', error);
    throw error;
  }
};

/**
 * Send daily report via WhatsApp to all configured numbers
 */
export const sendWhatsAppReport = async (date?: string): Promise<{
  success: boolean;
  message: string;
  date: string;
  entriesCount: number;
  totalNumbers: number;
  successCount: number;
  failureCount: number;
  results: Array<{
    phoneNumber: string;
    success: boolean;
    messageId?: string;
    error?: string;
    warning?: string;
  }>;
}> => {
  try {
    const response = await fetch(`${API_BASE_URL}/reports/daily/whatsapp/bulk`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ date }),
    });
    
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.message || `HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    
    // Backend returns the data directly, not wrapped in ApiResponse
    if (!result.success) {
      throw new Error(result.message || 'Failed to send WhatsApp report');
    }
    
    return result;
  } catch (error) {
    console.error('Error sending WhatsApp report:', error);
    throw error;
  }
};

/**
 * Send pie chart images via WhatsApp for a specific month/year
 * Merges selected charts vertically and sends via WhatsApp template message
 */
export const sendChartReport = async (
  year: string,
  month: string,
  charts: string[]
): Promise<{
  success: boolean;
  message: string;
  month: string;
  monthName: string;
  totalNumbers: number;
  successCount: number;
  failureCount: number;
  results: Array<{
    phoneNumber: string;
    chartType: string;
    success: boolean;
    messageId?: string;
    error?: string;
  }>;
}> => {
  try {
    const response = await fetch(`${API_BASE_URL}/reports/charts/whatsapp/template`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ year, month, charts }),
    });
    
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.message || `HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    
    if (!result.success) {
      throw new Error(result.message || 'Failed to send chart report');
    }
    
    return result;
  } catch (error) {
    console.error('Error sending chart report:', error);
    throw error;
  }
};

/**
 * Send entry data table image via WhatsApp
 */
export const sendEntryReport = async (
  entries: Array<{
    date: string;
    machine: string;
    color: string;
    customer: string;
    dcNo: string;
    weight: string;
  }>
): Promise<{
  success: boolean;
  message: string;
  entriesCount: number;
  totalNumbers: number;
  successCount: number;
  failureCount: number;
  results: Array<{
    phoneNumber: string;
    success: boolean;
    messageId?: string;
    error?: string;
  }>;
}> => {
  try {
    const response = await fetch(`${API_BASE_URL}/reports/entries/whatsapp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ entries }),
    });
    
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.message || `HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    
    if (!result.success) {
      throw new Error(result.message || 'Failed to send entry report');
    }
    
    return result;
  } catch (error) {
    console.error('Error sending entry report:', error);
    throw error;
  }
};

/**
 * Send single entry data as image via WhatsApp
 */
export const sendEntryImage = async (
  entry: {
    date: string;
    machine: string;
    color: string;
    customer: string;
    dcNo: string;
    weight: string;
  }
): Promise<{
  success: boolean;
  message: string;
  totalNumbers: number;
  successCount: number;
  failureCount: number;
  results: Array<{
    phoneNumber: string;
    success: boolean;
    messageId?: string;
    error?: string;
  }>;
}> => {
  try {
    const response = await fetch(`${API_BASE_URL}/reports/entry/whatsapp`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ entry }),
    });
    
    if (!response.ok) {
      const result = await response.json();
      throw new Error(result.message || `HTTP error! status: ${response.status}`);
    }
    
    const result = await response.json();
    
    if (!result.success) {
      throw new Error(result.message || 'Failed to send entry image');
    }
    
    return result;
  } catch (error) {
    console.error('Error sending entry image:', error);
    throw error;
  }
};

