import { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import Header from '../components/Header';
import LoadingSpinner from '../components/LoadingSpinner';
import { useToast } from '../components/Toast';
import { useAuth } from '../contexts/AuthContext';
import { useCompanySettings } from '../contexts/CompanySettingsContext';
import {
  updateCompanySettings,
  uploadCompanyLogo,
} from '../services/companySettings';
import { parseTermsLines, resolveCompanyAssetUrl } from '../utils/companyBranding';
import { Building2, Upload, Save } from 'lucide-react';

const ACCEPT_LOGO = 'image/jpeg,image/jpg,image/png,image/webp,image/svg+xml';

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result as string);
    reader.onerror = reject;
    reader.readAsDataURL(file);
  });
}

export default function CompanySettingsPage() {
  const navigate = useNavigate();
  const { addToast } = useToast();
  const { hasPermission } = useAuth();
  const { settings, loading, applySettings, refresh } = useCompanySettings();
  const canUpdate = hasPermission('Masters', 'update');

  const [form, setForm] = useState({
    companyName: '',
    address: '',
    email: '',
    phone: '',
    tagline: '',
    termsAndConditions: '',
    logoUrl: '',
  });
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);

  useEffect(() => {
    if (!loading) {
      setForm({
        companyName: settings.companyName || '',
        address: settings.address || '',
        email: settings.email || '',
        phone: settings.phone || '',
        tagline: settings.tagline || '',
        termsAndConditions: settings.termsAndConditions || '',
        logoUrl: settings.logoUrl || '',
      });
    }
  }, [loading, settings]);

  const handleSave = async () => {
    if (!form.companyName.trim()) {
      addToast('error', 'Company name is required');
      return;
    }
    setSaving(true);
    try {
      const updated = await updateCompanySettings({
        companyName: form.companyName.trim(),
        address: form.address.trim(),
        email: form.email.trim(),
        phone: form.phone.trim(),
        tagline: form.tagline.trim(),
        termsAndConditions: form.termsAndConditions,
        logoUrl: form.logoUrl || undefined,
      });
      applySettings(updated);
      addToast('success', 'Company settings saved — changes apply across the app');
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Failed to save settings');
    } finally {
      setSaving(false);
    }
  };

  const handleLogoUpload = async (file: File) => {
    setUploadingLogo(true);
    try {
      const dataUrl = await readFileAsDataUrl(file);
      const { url } = await uploadCompanyLogo(dataUrl);
      setForm((f) => ({ ...f, logoUrl: url }));
      await refresh();
      addToast('success', 'Logo uploaded');
    } catch (err: unknown) {
      addToast('error', err instanceof Error ? err.message : 'Logo upload failed');
    } finally {
      setUploadingLogo(false);
    }
  };

  const previewTerms = parseTermsLines(form.termsAndConditions);
  const logoSrc = resolveCompanyAssetUrl(form.logoUrl);

  if (loading) {
    return (
      <>
        <Header breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Company Settings', active: true },
        ]} showSearch={false} />
        <div className="page-content"><LoadingSpinner /></div>
      </>
    );
  }

  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Settings', onClick: () => navigate('/settings') },
          { label: 'Company Settings', active: true },
        ]}
        showSearch={false}
        actions={
          canUpdate ? (
            <button type="button" className="btn btn-primary" disabled={saving} onClick={() => void handleSave()}>
              <Save size={16} /> {saving ? 'Saving…' : 'Save Settings'}
            </button>
          ) : undefined
        }
      />
      <div className="page-content">
        <div className="page-grid" style={{ gridTemplateColumns: '1fr 360px', alignItems: 'start' }}>
          <div className="card" style={{ padding: 24 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 20 }}>
              <Building2 size={22} color="var(--color-primary)" />
              <div>
                <h2 style={{ margin: 0, fontSize: 18, fontWeight: 700 }}>Company Master Settings</h2>
                <p style={{ margin: '4px 0 0', fontSize: 13, color: 'var(--color-text-muted)' }}>
                  Used in sidebar, login, quotations, lab cards, PDF exports, and public pages
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
              <div className="form-group">
                <label className="form-label">Company Name *</label>
                <input
                  className="form-input"
                  value={form.companyName}
                  onChange={(e) => setForm({ ...form, companyName: e.target.value })}
                  disabled={!canUpdate}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Tagline</label>
                <input
                  className="form-input"
                  placeholder="Dyeing Architect"
                  value={form.tagline}
                  onChange={(e) => setForm({ ...form, tagline: e.target.value })}
                  disabled={!canUpdate}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Address</label>
                <textarea
                  className="form-input"
                  rows={2}
                  value={form.address}
                  onChange={(e) => setForm({ ...form, address: e.target.value })}
                  disabled={!canUpdate}
                />
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
                <div className="form-group">
                  <label className="form-label">Email</label>
                  <input
                    type="email"
                    className="form-input"
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    disabled={!canUpdate}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Phone</label>
                  <input
                    className="form-input"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    disabled={!canUpdate}
                  />
                </div>
              </div>

              <div className="form-group">
                <label className="form-label">Company Logo</label>
                {logoSrc ? (
                  <img
                    src={logoSrc}
                    alt="Company logo"
                    style={{ maxHeight: 64, maxWidth: 200, marginBottom: 10, objectFit: 'contain' }}
                  />
                ) : (
                  <p style={{ fontSize: 12, color: '#64748b', margin: '0 0 8px' }}>No logo uploaded</p>
                )}
                {canUpdate && (
                  <label className="btn btn-secondary" style={{ cursor: 'pointer', width: 'fit-content' }}>
                    <Upload size={14} /> {uploadingLogo ? 'Uploading…' : 'Upload logo'}
                    <input
                      type="file"
                      accept={ACCEPT_LOGO}
                      hidden
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleLogoUpload(f);
                        e.target.value = '';
                      }}
                    />
                  </label>
                )}
              </div>

              <div className="form-group">
                <label className="form-label">Terms &amp; Conditions</label>
                <span style={{ fontSize: 11, color: '#64748b' }}>One term per line — shown on lab cards and related documents</span>
                <textarea
                  className="form-input"
                  rows={8}
                  value={form.termsAndConditions}
                  onChange={(e) => setForm({ ...form, termsAndConditions: e.target.value })}
                  disabled={!canUpdate}
                  style={{ marginTop: 6, fontFamily: 'inherit' }}
                />
              </div>
            </div>
          </div>

          <div className="card" style={{ padding: 20, position: 'sticky', top: 24 }}>
            <h3 style={{ margin: '0 0 12px', fontSize: 14, fontWeight: 700 }}>Live preview</h3>
            <div style={{ textAlign: 'center', padding: 16, border: '1px solid #e2e8f0', borderRadius: 8, background: '#f8fafc' }}>
              {logoSrc ? (
                <img src={logoSrc} alt="" style={{ maxHeight: 48, marginBottom: 8, objectFit: 'contain' }} />
              ) : null}
              <div style={{ fontWeight: 800, fontSize: 16, color: '#1a3a6b' }}>{form.companyName || 'Company Name'}</div>
              <div style={{ fontSize: 11, color: '#64748b', marginTop: 2 }}>{form.tagline || 'Tagline'}</div>
              <div style={{ fontSize: 11, marginTop: 8, color: '#475569' }}>{form.address || 'Address'}</div>
              <div style={{ fontSize: 11, color: '#475569' }}>
                {[form.email, form.phone].filter(Boolean).join(' · ') || 'Contact details'}
              </div>
            </div>
            <div style={{ marginTop: 16 }}>
              <div style={{ fontSize: 11, fontWeight: 700, color: '#64748b', marginBottom: 6 }}>TERMS PREVIEW</div>
              <ol style={{ fontSize: 10, paddingLeft: 18, margin: 0, color: '#334155' }}>
                {previewTerms.map((t) => (
                  <li key={t} style={{ marginBottom: 4 }}>{t}</li>
                ))}
              </ol>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
