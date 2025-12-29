import { API_BASE_URL } from '@/lib/constants';

export interface DyeingEntry {
  id: string;
  date: string;
  machine: string;
  color: string;
  customer: string;
  dcNo: string;
  labNumber?: string;
  weight: string;
  loadingTime: string;
  unloadingTime: string;
  totalHours: string;
  process: string;
  remarks: string;
  editable?: boolean;
  createdAt?: string;
  updatedAt?: string;
}

interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  count?: number;
  error?: string;
}

/**
 * Fetch all dyeing entries
 */
export const fetchEntries = async (): Promise<DyeingEntry[]> => {
  try {
    const response = await fetch(`${API_BASE_URL}/entries`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DyeingEntry[]> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch entries');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching entries:', error);
    throw error;
  }
};

/**
 * Fetch a single entry by ID
 */
export const fetchEntry = async (id: string): Promise<DyeingEntry> => {
  try {
    const response = await fetch(`${API_BASE_URL}/entries/${id}`);
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DyeingEntry> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to fetch entry');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error fetching entry:', error);
    throw error;
  }
};

/**
 * Create a new dyeing entry
 */
export const createEntry = async (
  entry: Omit<DyeingEntry, 'id' | 'createdAt' | 'updatedAt'>
): Promise<DyeingEntry> => {
  try {
    const response = await fetch(`${API_BASE_URL}/entries`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(entry),
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DyeingEntry> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to create entry');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error creating entry:', error);
    throw error;
  }
};

/**
 * Update an existing entry
 */
export const updateEntry = async (
  id: string,
  entry: Omit<DyeingEntry, 'id' | 'createdAt' | 'updatedAt'>
): Promise<DyeingEntry> => {
  try {
    const response = await fetch(`${API_BASE_URL}/entries/${id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(entry),
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DyeingEntry> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to update entry');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error updating entry:', error);
    throw error;
  }
};

/**
 * Delete an entry
 */
export const deleteEntry = async (id: string): Promise<void> => {
  try {
    const response = await fetch(`${API_BASE_URL}/entries/${id}`, {
      method: 'DELETE',
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<void> = await response.json();
    
    if (!result.success) {
      throw new Error(result.message || 'Failed to delete entry');
    }
  } catch (error) {
    console.error('Error deleting entry:', error);
    throw error;
  }
};

/**
 * Toggle edit permission for an entry (admin only)
 */
export const toggleEntryEditPermission = async (id: string, editable: boolean): Promise<DyeingEntry> => {
  try {
    const response = await fetch(`${API_BASE_URL}/entries/${id}/toggle-edit`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ editable }),
    });
    
    if (!response.ok) {
      throw new Error(`HTTP error! status: ${response.status}`);
    }
    
    const result: ApiResponse<DyeingEntry> = await response.json();
    
    if (!result.success || !result.data) {
      throw new Error(result.message || 'Failed to toggle edit permission');
    }
    
    return result.data;
  } catch (error) {
    console.error('Error toggling edit permission:', error);
    throw error;
  }
};


