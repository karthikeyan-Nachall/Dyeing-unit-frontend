import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import {
  DEFAULT_COMPANY_SETTINGS,
  setCompanyBrandingCache,
  type CompanySettings,
} from '../utils/companyBranding';
import { fetchCompanySettings } from '../services/companySettings';

interface CompanySettingsContextValue {
  settings: CompanySettings;
  loading: boolean;
  refresh: () => Promise<void>;
  applySettings: (next: CompanySettings) => void;
}

const CompanySettingsContext = createContext<CompanySettingsContextValue>({
  settings: DEFAULT_COMPANY_SETTINGS,
  loading: true,
  refresh: async () => {},
  applySettings: () => {},
});

export function CompanySettingsProvider({ children }: { children: ReactNode }) {
  const [settings, setSettings] = useState<CompanySettings>(DEFAULT_COMPANY_SETTINGS);
  const [loading, setLoading] = useState(true);

  const applySettings = useCallback((next: CompanySettings) => {
    const merged = { ...DEFAULT_COMPANY_SETTINGS, ...next };
    setSettings(merged);
    setCompanyBrandingCache(merged);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const data = await fetchCompanySettings();
      applySettings(data);
    } catch {
      applySettings(DEFAULT_COMPANY_SETTINGS);
    } finally {
      setLoading(false);
    }
  }, [applySettings]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo(
    () => ({ settings, loading, refresh, applySettings }),
    [settings, loading, refresh, applySettings],
  );

  return (
    <CompanySettingsContext.Provider value={value}>
      {children}
    </CompanySettingsContext.Provider>
  );
}

export function useCompanySettings() {
  return useContext(CompanySettingsContext);
}
