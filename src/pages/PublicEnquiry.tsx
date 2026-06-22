import { useState, useEffect } from 'react';
import { 
  enquiryService, 
  fabricService, 
  lightSourceService, 
  colorService, 
  processRouteService 
} from '../services/api';
import { useCompanySettings } from '../contexts/CompanySettingsContext';
import { companyCopyrightText, resolveCompanyAssetUrl } from '../utils/companyBranding';
import {
  FabricMaster,
  LightSourceMaster,
  ColorMaster,
  ProcessRoute,
  EnquiryItem,
  type Enquiry,
} from '../types/types';
import LoadingSpinner from '../components/LoadingSpinner';
import { emitEnquiryCreated } from '../lib/enquiryNotificationEvents';
import { 
  AlertCircle, CheckCircle2, ChevronRight, Phone, Send, User, Mail, 
  Plus, Trash2, Building2, MapPin, Scale, Info, Layers, Palette, Route, X
} from 'lucide-react';
import { Select } from '../components/ui/select';


export default function PublicEnquiry() {
  const { settings } = useCompanySettings();
  const logoSrc = resolveCompanyAssetUrl(settings.logoUrl);
  const [fabrics, setFabrics] = useState<FabricMaster[]>([]);
  const [lightSources, setLightSources] = useState<LightSourceMaster[]>([]);
  const [colors, setColors] = useState<ColorMaster[]>([]);
  const [routes, setRoutes] = useState<ProcessRoute[]>([]);
  
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [form, setForm] = useState({
    customerName: '',
    email: '',
    phone: '',
    companyName: '',
    companyAddress: '',
    weight: '' as string | number,
    lightSourceId: '',
    items: [] as Partial<EnquiryItem>[]
  });

  useEffect(() => {
    const fetchData = async () => {
      try {
        const [fabRes, lightRes, colorRes, routeRes] = await Promise.all([
          fabricService.getAll(),
          lightSourceService.getAll(),
          colorService.getAll(),
          processRouteService.getAll(),
        ]);
        setFabrics(fabRes);
        setLightSources(lightRes);
        setColors(colorRes);
        setRoutes(routeRes);
        
        // Add one empty item by default
        setForm(prev => ({
          ...prev,
          items: [{ fabricId: undefined, colorId: undefined, processRouteIds: [], weight: undefined }]
        }));
      } catch (err) {
        console.error('Failed to load options', err);
      } finally {
        setLoading(false);
      }
    };
    fetchData();
  }, []);

  const addItem = () => {
    setForm({
      ...form,
      items: [...form.items, { fabricId: undefined, colorId: undefined, processRouteIds: [], weight: undefined }]
    });
  };

  const removeItem = (index: number) => {
    const newItems = [...form.items];
    newItems.splice(index, 1);
    setForm({ ...form, items: newItems });
  };

  const updateItem = (index: number, field: keyof EnquiryItem, value: any) => {
    const newItems = [...form.items];
    const numericFields = ['fabricId', 'colorId', 'weight'];
    const finalValue = numericFields.includes(field as string) && value !== '' ? Number(value) : value;
    newItems[index] = { ...newItems[index], [field]: finalValue };
    setForm({ ...form, items: newItems });
  };

  const handleSubmit = async () => {
    if (!form.customerName || !form.email || !form.phone) {
      setError('Please provide your name, email, and phone number.');
      return;
    }

    if (form.items.length === 0) {
      setError('Please add at least one enquiry item.');
      return;
    }

    setSubmitting(true);
    setError(null);
    try {
      const created = await enquiryService.create({
        customerName: form.customerName,
        email: form.email,
        phone: form.phone,
        companyName: form.companyName,
        companyAddress: form.companyAddress,
        weight: form.weight ? Number(form.weight) : undefined,
        lightSourceId: form.lightSourceId ? Number(form.lightSourceId) : undefined,
        priority: 1, // Default
        selfService: true,
        items: form.items.map((item, ix) => ({
          fabricId: item.fabricId ? Number(item.fabricId) : undefined,
          colorId: item.colorId ? Number(item.colorId) : undefined,
          processRouteIds: JSON.stringify(
            Array.isArray(item.processRouteIds) ? item.processRouteIds.map(Number) : [],
          ),
          finishRouteIds: JSON.stringify([]),
          weight: item.weight ? Number(item.weight) : undefined,
          lineNo: ix + 1,
          status: 1,
          lotStatus: 'Pending',
        })),
      } as never);
      emitEnquiryCreated(
        (created as Enquiry) || {
          customerName: form.customerName,
          email: form.email,
          createdAt: new Date().toISOString(),
        }
      );
      setSubmitted(true);
    } catch (err: any) {
      console.error(err);
      setError(err.response?.data?.error?.message || 'Something went wrong. Please try again later.');
    } finally {
      setSubmitting(false);
    }
  };

  if (submitted) {
    return (
      <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', background: '#f8fafc', padding: '20px' }}>
        <div style={{ maxWidth: '500px', width: '100%', background: 'white', padding: '40px', borderRadius: '16px', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.1)', textAlign: 'center' }}>
          <div style={{ width: '64px', height: '64px', background: '#ecfdf5', color: '#10b981', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center', margin: '0 auto 24px' }}>
            <CheckCircle2 size={32} />
          </div>
          <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#111827', marginBottom: '12px' }}>Request Received!</h1>
          <p style={{ color: '#64748b', marginBottom: '32px', lineHeight: 1.6 }}>Thank you for your interest in <strong>{settings.companyName}</strong>. Our technical team will review your enquiry and get back to you shortly.</p>
          <button 
            className="btn btn-primary" 
            style={{ width: '100%', height: '48px' }}
            onClick={() => { 
              setSubmitted(false); 
              setForm({ 
                customerName: '', email: '', phone: '', companyName: '', companyAddress: '', weight: '', lightSourceId: '', 
                items: [{ fabricId: undefined, colorId: undefined, processRouteIds: [], weight: undefined }] 
              }); 
            }}
          >
            Submit Another Enquiry
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ height: '100vh', display: 'flex', background: '#fcfcfd', overflow: 'hidden', fontSize: '13px' }}>
      {/* Left Side: Enquiry Form (Compact) */}
      <div style={{ flex: '1', display: 'flex', flexDirection: 'column', padding: '30px 40px', background: 'white', overflow: 'hidden' }}>
        <div style={{ marginBottom: '24px' }}>
          <h1 style={{ fontSize: '24px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>Technical Enquiry</h1>
          <p style={{ color: '#64748b', fontSize: '13px' }}>Precision dyeing specifications matching.</p>
        </div>

        {error && (
          <div style={{ padding: '8px 12px', background: '#fef2f2', color: '#b91c1c', borderRadius: '8px', marginBottom: '16px', display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px', border: '1px solid #fee2e2' }}>
            <AlertCircle size={14} /> {error}
          </div>
        )}

        {/* Combined Contact & Company Info - Single Row Grid */}
        <div style={{ display: 'grid', gridTemplateColumns: '1.2fr 1fr', gap: '20px', marginBottom: '24px', background: '#f8fafc', padding: '20px', borderRadius: '12px', border: '1px solid #f1f5f9' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '11px', fontWeight: 600 }}>Full Name *</label>
              <input type="text" className="form-input" placeholder="Your Name" value={form.customerName} onChange={(e) => setForm({...form, customerName: e.target.value})} style={{ height: '36px', fontSize: '13px' }} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '11px', fontWeight: 600 }}>Phone *</label>
              <input type="tel" className="form-input" placeholder="Phone" value={form.phone} onChange={(e) => setForm({...form, phone: e.target.value})} style={{ height: '36px', fontSize: '13px' }} />
            </div>
            <div className="form-group" style={{ marginBottom: 0, gridColumn: 'span 2' }}>
              <label className="form-label" style={{ fontSize: '11px', fontWeight: 600 }}>Email *</label>
              <input type="email" className="form-input" placeholder="Email" value={form.email} onChange={(e) => setForm({...form, email: e.target.value})} style={{ height: '36px', fontSize: '13px' }} />
            </div>
          </div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', borderLeft: '1px solid #e2e8f0', paddingLeft: '20px' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '11px', fontWeight: 600 }}>Company Name</label>
              <input type="text" className="form-input" placeholder="Company Name" value={form.companyName} onChange={(e) => setForm({...form, companyName: e.target.value})} style={{ height: '36px', fontSize: '13px' }} />
            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '11px', fontWeight: 600 }}>Company Address</label>
              <input type="text" className="form-input" placeholder="City, State" value={form.companyAddress} onChange={(e) => setForm({...form, companyAddress: e.target.value})} style={{ height: '36px', fontSize: '13px' }} />
            </div>
          </div>
        </div>

        {/* Items Section - Scrollable area for items ONLY if needed, but keeping it tight */}
        <div style={{ flex: '1', display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
            <h3 style={{ fontSize: '14px', fontWeight: 700, color: '#1e293b' }}>Enquiry Items</h3>
            <button className="btn btn-secondary" onClick={addItem} style={{ height: '28px', padding: '0 10px', fontSize: '11px' }}>
              <Plus size={12} /> Add Item
            </button>
          </div>

          <div style={{ overflowY: 'auto', flex: '1', display: 'flex', flexDirection: 'column', gap: '10px', paddingRight: '4px' }}>
            {form.items.map((item, index) => (
              <div key={index} style={{ background: '#ffffff', padding: '14px', borderRadius: '10px', border: '1px solid #e2e8f0', position: 'relative' }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 100px 40px', gap: '12px', alignItems: 'end' }}>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '10px' }}>Fabric</label>
                    <Select
                      value={item.fabricId ? String(item.fabricId) : ""}
                      onValueChange={(val) => updateItem(index, 'fabricId', val)}
                      placeholder="Select"
                      className="h-10 text-[13px]"
                      options={fabrics.map(f => ({ value: String(f.fabricId), label: f.fabricName }))}
                    />

                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '10px' }}>Color</label>
                    <Select
                      value={item.colorId ? String(item.colorId) : ""}
                      onValueChange={(val) => updateItem(index, 'colorId', val)}
                      placeholder="Select"
                      className="h-10 text-[13px]"
                      options={colors.map(c => ({ value: String(c.colorMasterId), label: c.colorName }))}
                    />

                  </div>
                  <div className="form-group" style={{ marginBottom: 0 }}>
                    <label className="form-label" style={{ fontSize: '10px' }}>Weight (kg)</label>
                    <input type="number" className="form-input" placeholder="0" value={item.weight || ''} onChange={(e) => updateItem(index, 'weight', e.target.value)} style={{ height: '40px', fontSize: '13px' }} />
                  </div>
                  {form.items.length > 1 && (
                    <button onClick={() => removeItem(index)} style={{ height: '40px', width: '40px', display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#ef4444', background: '#fef2f2', border: '1px solid #fee2e2', borderRadius: '6px', cursor: 'pointer' }}>
                      <Trash2 size={16} />
                    </button>
                  )}
                  <div className="form-group" style={{ marginBottom: 0, gridColumn: 'span 4' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                      {routes.map(r => (
                        <label key={r.routeId} style={{ 
                          display: 'flex', alignItems: 'center', gap: '4px', padding: '3px 8px', 
                          background: item.processRouteIds?.includes(r.routeId!) ? '#3b82f6' : '#f8fafc',
                          borderRadius: '4px', fontSize: '10px', cursor: 'pointer',
                          color: item.processRouteIds?.includes(r.routeId!) ? 'white' : '#64748b',
                          border: '1px solid #e2e8f0'
                        }}>
                          <input type="checkbox" checked={item.processRouteIds?.includes(r.routeId!)} onChange={(e) => {
                            const currentIds = item.processRouteIds || [];
                            const nextIds = e.target.checked ? [...currentIds, r.routeId!] : currentIds.filter(id => id !== r.routeId);
                            updateItem(index, 'processRouteIds', nextIds);
                          }} style={{ display: 'none' }} />
                          {r.routeName}
                        </label>
                      ))}
                    </div>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>

        {/* Summary & Submit - Bottom Fixed */}
        <div style={{ marginTop: '12px', paddingTop: '12px', borderTop: '1px solid #f1f5f9' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 200px', gap: '16px', alignItems: 'end' }}>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '11px' }}>Light Source</label>
              <Select
                value={form.lightSourceId ? String(form.lightSourceId) : ""}
                onValueChange={(val) => setForm({...form, lightSourceId: String(val)})}

                placeholder="Standard"
                className="h-10 text-[13px]"
                options={lightSources.map(ls => ({ value: String(ls.lightSourceId), label: ls.lightSourceName }))}
              />

            </div>
            <div className="form-group" style={{ marginBottom: 0 }}>
              <label className="form-label" style={{ fontSize: '11px' }}>Total weight (kg)</label>
              <input type="number" className="form-input" value={form.weight} onChange={(e) => setForm({...form, weight: e.target.value})} style={{ height: '40px', fontSize: '13px' }} />
            </div>
            <button 
              className="btn btn-primary" 
              onClick={handleSubmit} 
              disabled={submitting}
              style={{ height: '44px', fontWeight: 700, fontSize: '14px', borderRadius: '10px' }}
            >
              {submitting ? <LoadingSpinner size="sm" /> : <><Send size={16} /> Submit Enquiry</>}
            </button>
          </div>
        </div>
      </div>

      {/* Right Sidebar: Fixed Height Info */}
      <div style={{ width: '340px', background: '#1f6f78', color: 'white', display: 'flex', flexDirection: 'column' }}>
        <div style={{ padding: '30px' }}>
          {logoSrc ? (
            <img src={logoSrc} alt="" style={{ maxHeight: 40, marginBottom: 12, objectFit: 'contain' }} />
          ) : null}
          <h2 style={{ fontSize: '18px', fontWeight: 800, marginBottom: '20px' }}>{settings.companyName}</h2>
          
          <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            {settings.address ? (
              <div style={{ display: 'flex', gap: '12px' }}>
                <MapPin size={16} className="text-primary" style={{ flexShrink: 0 }} />
                <p style={{ fontSize: '12px', color: '#94a3b8', lineHeight: 1.5 }}>{settings.address}</p>
              </div>
            ) : null}
            {settings.email ? (
              <div style={{ display: 'flex', gap: '12px' }}>
                <Mail size={16} className="text-primary" style={{ flexShrink: 0 }} />
                <p style={{ fontSize: '12px', color: '#94a3b8' }}>{settings.email}</p>
              </div>
            ) : null}
            {settings.phone ? (
              <div style={{ display: 'flex', gap: '12px' }}>
                <Phone size={16} className="text-primary" style={{ flexShrink: 0 }} />
                <p style={{ fontSize: '12px', color: '#94a3b8' }}>{settings.phone}</p>
              </div>
            ) : null}
          </div>
        </div>

        <div style={{ height: '220px', padding: '0 20px' }}>
          <div style={{ width: '100%', height: '100%', borderRadius: '12px', overflow: 'hidden', border: '1px solid rgba(255,255,255,0.1)' }}>
            <iframe title="Map" width="100%" height="100%" frameBorder="0" style={{ border: 0 }} src="https://www.google.com/maps/embed?pb=!1m18!1m12!1m3!1d3916.3267527633276!2d77.3411!3d11.0264!2m3!1f0!2f0!3f0!3m2!1i1024!2i768!4f13.1!3m3!1m2!1s0x3ba9067b8a786013%3A0x6739832263548970!2zYXAgbmFnYXIsIFRpcnVwcHVyLCBUYW1pbCBOYWR1IDY0MTYwNQ!5e0!3m2!1sen!2sin!4v1714467000000!5m2!1sen!2sin" allowFullScreen></iframe>
          </div>
        </div>

        {/* Certifications in Sidebar Footer */}
        <div style={{ padding: '20px 30px', borderTop: '1px solid rgba(255,255,255,0.05)', marginTop: 'auto' }}>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
            {['ISO 9001', 'ISO 14001', 'OEKO-TEX', 'GOTS'].map(s => (
              <div key={s} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <CheckCircle2 size={10} className="text-primary" />
                <span style={{ fontSize: '10px', fontWeight: 600, color: '#94a3b8' }}>{s}</span>
              </div>
            ))}
          </div>
          <p style={{ fontSize: '10px', color: '#475569', marginTop: '16px', textAlign: 'center' }}>
            {companyCopyrightText(settings)}
          </p>
        </div>
      </div>
    </div>
  );
}
