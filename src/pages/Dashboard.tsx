import { useEffect, useState } from 'react';
import Header from '../components/Header';
import StatCard from '../components/StatCard';
import LoadingSpinner from '../components/LoadingSpinner';
import { customerService, chemicalService, dyeService, colorService } from '../services/api';
import { formatCurrency } from '../utils/utils';
import {
  ShoppingCart,
  Package,
  FlaskConical,
  Droplets,
  Star,
  Info,
} from 'lucide-react';

/* static demo data for dashboard widgets */
const recentOrders = [
  { id: '#ORD-9021', customer: 'Global Textiles Ltd.', fabric: 'Organic Cotton', status: 'Processing', time: '2h 15m' },
  { id: '#ORD-9022', customer: 'Heritage Fabrics', fabric: 'Polyester Blend', status: 'Awaiting Approval', time: '4h 45m' },
  { id: '#ORD-9023', customer: 'Loom & Weave', fabric: 'Silk Chiffon', status: 'In Quality Check', time: '1h 10m' },
  { id: '#ORD-9024', customer: 'Skyline Apparel', fabric: 'Heavy Denim', status: 'Processing', time: '6h 30m' },
  { id: '#ORD-9025', customer: 'Nordic Knits', fabric: 'Merino Wool', status: 'Delayed', time: '--' },
];

const topCustomers = [
  { name: 'Global Textiles', orders: 42, initial: 'G', color: 'avatar-blue' },
  { name: 'Heritage Fabrics', orders: 38, initial: 'H', color: 'avatar-green' },
  { name: 'Loom & Weave', orders: 25, initial: 'L', color: 'avatar-purple' },
];

const mostUsedColors = [
  { name: 'Industrial Navy', usage: '24%', hex: '#1a3a6b' },
  { name: 'Forest Resin', usage: '18%', hex: '#2e7d32' },
  { name: 'Safety Ochre', usage: '15%', hex: '#bf6a02' },
  { name: 'Machine Grey', usage: '12%', hex: '#9e9e9e' },
];

function statusBadge(status: string) {
  const map: Record<string, string> = {
    Processing: 'badge-processing',
    'Awaiting Approval': 'badge-warning',
    'In Quality Check': 'badge-info',
    Delayed: 'badge-delayed',
  };
  return <span className={`badge ${map[status] || 'badge-info'}`}>{status}</span>;
}

export default function Dashboard() {
  const [customerCount, setCustomerCount] = useState(0);
  const [chemicalCount, setChemicalCount] = useState(0);
  const [dyeCount, setDyeCount] = useState(0);
  const [colorCount, setColorCount] = useState(0);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      try {
        const [cc, chc, dc, clc] = await Promise.all([
          customerService.count().catch(() => 0),
          chemicalService.count().catch(() => 0),
          dyeService.count().catch(() => 0),
          colorService.count().catch(() => 0),
        ]);
        setCustomerCount(cc);
        setChemicalCount(chc);
        setDyeCount(dc);
        setColorCount(clc);
      } finally {
        setLoading(false);
      }
    }
    load();
  }, []);

  if (loading) return <><Header title="Ganapathy process" breadcrumbs={[{ label: 'Factory' }, { label: 'Dashboard', active: true }]} /><div className="page-content"><LoadingSpinner /></div></>;

  return (
    <>
      {/* <Header
        title="Ganapathy Process"
        breadcrumbs={[{ label: 'Factory' }, { label: 'Dashboard', active: true }]}
        searchPlaceholder="Search orders, batches..."
      /> */}
      <div className="page-content">
        {/* Page Title */}
        <div className="page-header">
          <h1 className="page-title">Factory Overview</h1>
          <p className="page-subtitle">Real-time performance metrics for dyeing operations.</p>
        </div>

        {/* Stat Cards */}
        <div className="stats-row" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
          <StatCard label="Total Orders Today" value="124" icon={<ShoppingCart />} />
          <StatCard label="Active Batches" value="42" icon={<Package />} />
          <StatCard label="Total Chemical Cost" value={formatCurrency(8240)} icon={<FlaskConical />} />
          <StatCard label="Total Dye Cost" value={formatCurrency(12890)} icon={<Droplets />} />
        </div>

        {/* Main Grid */}
        <div className="page-grid">
          {/* Left: Recent Orders Table */}
          <div>
            <div className="table-container">
              <div className="table-header">
                <h3 className="section-title" style={{ marginBottom: 0 }}>Recent Orders</h3>
                <a href="#" style={{ fontSize: '13px', fontWeight: 500 }}>View All Orders</a>
              </div>
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Order ID</th>
                    <th>Customer</th>
                    <th>Fabric Type</th>
                    <th>Status</th>
                    <th>Estimated Time</th>
                  </tr>
                </thead>
                <tbody>
                  {recentOrders.map((order) => (
                    <tr key={order.id}>
                      <td style={{ fontWeight: 600 }}>{order.id}</td>
                      <td>{order.customer}</td>
                      <td>{order.fabric}</td>
                      <td>{statusBadge(order.status)}</td>
                      <td>{order.time}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {/* Dye Machine Status */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '20px', marginTop: '24px' }}>
              <div className="card">
                <h4 style={{ fontSize: '11px', fontWeight: 700, textTransform: 'uppercase', letterSpacing: '1px', color: 'var(--color-text-muted)', marginBottom: '16px' }}>Dye Machine Status</h4>
                <div style={{ marginBottom: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px' }}>
                    <span>🟢 Machine #01 - Active</span>
                    <span style={{ fontWeight: 600 }}>85% Capacity</span>
                  </div>
                  <div style={{ height: '6px', background: '#e3f2fd', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: '85%', height: '100%', background: 'var(--color-primary)', borderRadius: '3px' }} />
                  </div>
                </div>
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '6px', fontSize: '13px' }}>
                    <span>🟠 Machine #02 - Cooling</span>
                    <span style={{ fontWeight: 600 }}>20% Capacity</span>
                  </div>
                  <div style={{ height: '6px', background: '#fff3e0', borderRadius: '3px', overflow: 'hidden' }}>
                    <div style={{ width: '20%', height: '100%', background: 'var(--color-warning)', borderRadius: '3px' }} />
                  </div>
                </div>
              </div>


            </div>
          </div>

          {/* Right Sidebar Widgets */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
            {/* Top Customers */}
            <div className="card">
              <h3 style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>
                <Star size={18} color="var(--color-cta)" /> Top Customers
              </h3>
              {topCustomers.map((c) => (
                <div key={c.name} style={{ display: 'flex', alignItems: 'center', gap: '12px', padding: '10px 0', borderBottom: '1px solid var(--color-border-light)' }}>
                  <div className={`avatar-circle ${c.color}`}>{c.initial}</div>
                  <div style={{ flex: 1 }}>
                    <div style={{ fontWeight: 600, fontSize: '14px' }}>{c.name}</div>
                  </div>
                  <div style={{ textAlign: 'right' }}>
                    <div style={{ fontWeight: 700, color: 'var(--color-primary)', fontSize: '14px' }}>{c.orders}</div>
                    <div style={{ fontSize: '11px', color: 'var(--color-accent)' }}>Orders</div>
                  </div>
                </div>
              ))}
            </div>

            {/* Most Used Colors */}
            <div className="card">
              <h3 style={{ fontSize: '16px', fontWeight: 700, marginBottom: '16px' }}>Most Used Colors</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px' }}>
                {mostUsedColors.map((c) => (
                  <div key={c.name} style={{ textAlign: 'center', padding: '12px', borderRadius: '10px', background: 'var(--color-bg)' }}>
                    <div style={{ width: '48px', height: '48px', borderRadius: '50%', background: c.hex, margin: '0 auto 8px' }} />
                    <div style={{ fontWeight: 600, fontSize: '12px' }}>{c.name}</div>
                    <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{c.usage} usage</div>
                  </div>
                ))}
              </div>
            </div>

            {/* Quick Stats from API */}
            <div className="card" style={{ background: 'var(--color-primary-lighter)' }}>
              <h4 style={{ fontSize: '12px', fontWeight: 700, color: 'var(--color-primary)', marginBottom: '12px', textTransform: 'uppercase', letterSpacing: '0.8px' }}>System Stats</h4>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', fontSize: '13px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Customers</span><strong>{customerCount}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Chemicals</span><strong>{chemicalCount}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Dyes</span><strong>{dyeCount}</strong></div>
                <div style={{ display: 'flex', justifyContent: 'space-between' }}><span>Colors</span><strong>{colorCount}</strong></div>
              </div>
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
