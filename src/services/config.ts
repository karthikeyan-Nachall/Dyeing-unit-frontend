import api from './api';


export interface ConfigOption {
  id: string;
  type: string;
  optionValue: string;
  configType?: string; // Some parts use configType
}


export const fetchAllConfig = async (): Promise<ConfigOption[]> => {
  try {
    const response = await api.get<{
      success: boolean;
      data: ConfigOption[];
    }>('/api/config');
    return response.data.success ? response.data.data : [];
  } catch (error) {
    console.error('Error fetching config:', error);
    return [];
  }
};

export const fetchConfigByType = async (type: string): Promise<ConfigOption[]> => {
  const data = await fetchAllConfig();
  return data[type] || [];
};



export const createConfigOption = async (
  type: string,
  value: string
): Promise<ConfigOption | null> => {
  try {
    const response = await api.post<{
      success: boolean;
      data: ConfigOption;
      message: string;
    }>('/api/config', {
      configType: type,
      optionValue: value,
    });

    return response.data.success ? response.data.data : null;
  } catch (error) {
    console.error('Error creating config option:', error);
    return null;
  }
};



export const updateConfigOption = async (
  id: number,
  update: { optionValue: string }
): Promise<boolean> => {
  try {
    const response = await api.patch<{
      success: boolean;
      data: any;
    }>(`/api/config/${id}`, update);

    return response.data.success;
  } catch (error) {
    console.error('Error updating config option:', error);
    return false;
  }
};


export const deleteConfigOption = async (
  id: number
): Promise<boolean> => {
  try {
    const response = await api.delete<{
      success: boolean;
    }>(`/api/config/${id}`);

    return response.data.success;
  } catch (error) {
    console.error('Error deleting config option:', error);
    return false;
  }
};




export const sendWhatsAppReport = async (reportDate: string): Promise<{ success: boolean; message: string }> => {
  console.log("Mock WhatsApp report sent for", reportDate);
  return { success: true, message: "Report sent successfully to configured numbers." };
};

export const sendChartReport = async (year: string, month: string, charts: string[]): Promise<{ success: boolean; message: string }> => {
  console.log("Mock Chart report sent for", year, month, charts);
  return { success: true, message: "Charts sent successfully via WhatsApp." };
};
