import { useNavigate } from 'react-router-dom';
import Header from '../../components/Header';
import { useAuth } from '../../contexts/AuthContext';
import {
  Building2,
  Users,
  Tag,
  Layers,
  Factory,
  Sun,
  FlaskConical,
  Droplets,
  Palette,
  ListOrdered,
  Route,
  Beaker,
  Settings,
  Shield,
} from 'lucide-react';

const settingsLinks = [
  { to: '/company-settings', label: 'Company Settings', icon: Building2, module: 'Masters' },
  { to: '/customers', label: 'Customer Master', icon: Users, module: 'Masters' },
  { to: '/brands', label: 'Brand Master', icon: Tag, module: 'Masters' },
  { to: '/fabrics', label: 'Fabric Master', icon: Layers, module: 'Masters' },
  { to: '/machines', label: 'Machine Master', icon: Factory, module: 'Masters' },
  { to: '/light-sources', label: 'Light Source Master', icon: Sun, module: 'Masters' },
  { to: '/chemicals', label: 'Chemical Master', icon: FlaskConical, module: 'Masters' },
  { to: '/dyes', label: 'Dye Master', icon: Droplets, module: 'Masters' },
  { to: '/colors', label: 'Color Master', icon: Palette, module: 'Masters' },
  { to: '/process-stages', label: 'Process Stages', icon: ListOrdered, module: 'Masters' },
  { to: '/process-routes', label: 'Process Routes', icon: Route, module: 'Masters' },
  { to: '/finish-routes', label: 'Finish Routes', icon: Route, module: 'Masters' },
  { to: '/chemical-usage', label: 'Process / MLR', icon: Beaker, module: 'Lab' },
  { to: '/dyeing/config', label: 'Config', icon: Settings, module: 'Masters' },
  { to: '/user-management', label: 'User Management', icon: Shield, module: 'User' },
];

export default function SettingsHubPage() {
  const navigate = useNavigate();
  const { hasPermission } = useAuth();
  const visible = settingsLinks.filter((l) => hasPermission(l.module, 'read'));

  return (
    <>
      <Header
        breadcrumbs={[
          { label: 'Home', onClick: () => navigate('/') },
          { label: 'Settings', active: true },
        ]}
        showSearch={false}
      />
      <div className="page-content workflow-page">
        <div className="workflow-page__title-row">
          <div>
            <h2>Settings</h2>
            <p>Master data, company profile, users, and configuration.</p>
          </div>
        </div>
        <div className="workflow-hub-cards workflow-hub-cards--grid">
          {visible.map((link) => {
            const Icon = link.icon;
            return (
              <button key={link.to} type="button" className="workflow-hub-card" onClick={() => navigate(link.to)}>
                <Icon size={22} />
                <strong>{link.label}</strong>
              </button>
            );
          })}
        </div>
      </div>
    </>
  );
}
