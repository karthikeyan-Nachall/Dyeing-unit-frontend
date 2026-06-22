import axios from 'axios';
import type { CompanySettings } from '../utils/companyBranding';

const publicApi = axios.create({
  baseURL: import.meta.env.VITE_API_BASE_URL || 'http://localhost:3000',
  headers: { 'Content-Type': 'application/json' },
  timeout: 15000,
});

/** Attach auth token when available (for save/upload) */
function authHeaders() {
  const token = localStorage.getItem('dyeing_token');
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchCompanySettings(): Promise<CompanySettings> {
  const { data } = await publicApi.get<CompanySettings>('/api/company-settings');
  return data;
}

export async function updateCompanySettings(
  body: Partial<CompanySettings>,
): Promise<CompanySettings> {
  const { data } = await publicApi.put<CompanySettings>('/api/company-settings', body, {
    headers: authHeaders(),
  });
  return data;
}

export async function uploadCompanyLogo(dataUrl: string): Promise<{ url: string }> {
  const { data } = await publicApi.post<{ url: string }>(
    '/api/company-settings/upload-logo',
    { dataUrl },
    { headers: authHeaders() },
  );
  return data;
}
