export interface ConfigOption {
  id: string;
  type: string;
  optionValue: string;
  configType?: string; // Some parts use configType
}

const STORAGE_KEY = 'dyeing_config';

export const fetchAllConfig = async (): Promise<Record<string, ConfigOption[]>> => {
  const data = JSON.parse(localStorage.getItem(STORAGE_KEY) || '{}');
  return data;
};

export const fetchConfigByType = async (type: string): Promise<ConfigOption[]> => {
  const data = await fetchAllConfig();
  return data[type] || [];
};

export const createConfigOption = async (type: string, value: string): Promise<void> => {
  const data = await fetchAllConfig();
  if (!data[type]) data[type] = [];
  data[type].push({ 
    id: Math.random().toString(36).substr(2, 9), 
    type: type, 
    optionValue: value,
    configType: type 
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
};

export const updateConfigOption = async (id: string, update: { optionValue: string }): Promise<void> => {
  const data = await fetchAllConfig();
  Object.keys(data).forEach(key => {
    const idx = data[key].findIndex(o => o.id === id);
    if (idx !== -1) {
      data[key][idx].optionValue = update.optionValue;
    }
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
};

export const deleteConfigOption = async (id: string): Promise<void> => {
  const data = await fetchAllConfig();
  Object.keys(data).forEach(key => {
    data[key] = data[key].filter(o => o.id !== id);
  });
  localStorage.setItem(STORAGE_KEY, JSON.stringify(data));
};

export const sendWhatsAppReport = async (reportDate: string): Promise<{ success: boolean; message: string }> => {
  console.log("Mock WhatsApp report sent for", reportDate);
  return { success: true, message: "Report sent successfully to configured numbers." };
};

export const sendChartReport = async (year: string, month: string, charts: string[]): Promise<{ success: boolean; message: string }> => {
  console.log("Mock Chart report sent for", year, month, charts);
  return { success: true, message: "Charts sent successfully via WhatsApp." };
};
