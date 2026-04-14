import api from './api';

export interface DyeingEntry {
  id: string | number;
  date: string;
  machine: string;
  color: string;
  customer: string;
  dcNo: string;
  weight: string;
  loadingTime: string;
  unloadingTime: string;
  totalHours: string;
  process: string;
  remarks: string;
  labNumber?: string;
  editable?: boolean;
}

export const fetchEntries = async (): Promise<DyeingEntry[]> => {
  try {
    const { data } = await api.get<{ success: boolean; data: DyeingEntry[] }>('/api/entries');
    return data.success ? data.data : [];
  } catch (error) {
    console.error('Error fetching dyeing entries:', error);
    return [];
  }
};

export const createEntry = async (entry: Omit<DyeingEntry, 'id'>): Promise<void> => {
  try {
    await api.post('/api/entries', entry);
  } catch (error) {
    console.error('Error creating dyeing entry:', error);
    throw error;
  }
};

export const updateEntry = async (id: string | number, entry: Omit<DyeingEntry, 'id'>): Promise<void> => {
  try {
    await api.put(`/api/entries/${id}`, entry);
  } catch (error) {
    console.error('Error updating dyeing entry:', error);
    throw error;
  }
};

export const deleteEntry = async (id: string | number): Promise<void> => {
  try {
    await api.delete(`/api/entries/${id}`);
  } catch (error) {
    console.error('Error deleting dyeing entry:', error);
    throw error;
  }
};

export const toggleEntryEditPermission = async (id: string | number, status: boolean): Promise<void> => {
  try {
    await api.patch(`/api/entries/${id}/toggle-edit`, { editable: status });
  } catch (error) {
    console.error('Error toggling edit permission:', error);
    throw error;
  }
};

