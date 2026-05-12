import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  PieChart,
  Users,
  ClipboardList,
  FlaskConical,
  Droplets,
  Palette,
  ListOrdered,
  Calculator,
  Beaker,
  ChevronDown,
  Database,
  Factory,
  Table2,
  Settings,
  LogOut,
  User as UserIcon,
  Menu,
  ChevronLeft,
  Tag,
  Layers,
  Sun,
  Shield,
  MessageSquare,
  Route,
  FileText,
  Package,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';

const masterItems = [
  { to: '/customers', label: 'Customer Master', icon: Users, module: 'Masters' },
  { to: '/brands', label: 'Brand Master', icon: Tag, module: 'Masters' },
  { to: '/fabrics', label: 'Fabric Master', icon: Layers, module: 'Masters' },
  { to: '/light-sources', label: 'Light Source Master', icon: Sun, module: 'Masters' },
  { to: '/chemicals', label: 'Chemical Master', icon: FlaskConical, module: 'Masters' },
  { to: '/dyes', label: 'Dye Master', icon: Droplets, module: 'Masters' },
  { to: '/colors', label: 'Color Master', icon: Palette, module: 'Masters' },
  { to: '/process-stages', label: 'Process Stages', icon: ListOrdered, module: 'Masters' },
  { to: '/process-routes', label: 'Process Route Master', icon: Route, module: 'Masters' },
  { to: '/finish-routes', label: 'Finish Route Master', icon: Route, module: 'Masters' },
  { to: '/chemical-usage', label: 'Process / MLR', icon: Beaker, module: 'Lab' },
  { to: '/dyeing/config', label: 'Config', icon: Settings, module: 'Masters' },
  { to: '/user-management', label: 'User Management', icon: Shield, module: 'User' },
];

const enquiryItems = [
  { to: '/enquiry-management', label: 'Enquiry Management', icon: MessageSquare, module: 'Enquiry' },
  { to: '/quotation-queue', label: 'Quotation Queue', icon: FileText, module: 'Orders' },
  { to: '/rate-calculator', label: 'Rate Calculator', icon: Calculator, module: 'RateCalculator' },
];


const dyeingItems = [
  { to: '/dyeing', label: 'Data Entry', icon: Table2, module: 'DyeingOverview' },
];

type SidebarAccordion = 'master' | 'enquiry' | 'dyeing';

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [expanded, setExpanded] = useState<SidebarAccordion | null>(null);
  const { user, logout, hasPermission } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const visibleDyeingItems = dyeingItems.filter(() => hasPermission('DyeingOverview', 'read'));

  const visibleMasterItems = masterItems.filter((item) => hasPermission(item.module, 'read'));

  const visibleEnquiryItems = enquiryItems.filter((item) => hasPermission(item.module, 'read'));

  const toggleAccordion = (group: SidebarAccordion) => {
    setExpanded((prev) => (prev === group ? null : group));
  };

  /* Sync expanded section with current route — only one group open */
  useEffect(() => {
    const onMaster = masterItems.some((item) => location.pathname === item.to);
    const onEnquiry = enquiryItems.some((item) => location.pathname === item.to);
    const onDyeing =
      dyeingItems.some((item) => location.pathname === item.to) ||
      location.pathname.startsWith('/dyeing');

    if (onMaster) setExpanded('master');
    else if (onEnquiry) setExpanded('enquiry');
    else if (onDyeing) setExpanded('dyeing');
    else setExpanded(null);
  }, [location.pathname]);

  const masterActive = masterItems.some((item) => location.pathname === item.to);
  const enquiryActive = enquiryItems.some((item) => location.pathname === item.to);
  const dyeingActive =
    dyeingItems.some((item) => location.pathname === item.to) || location.pathname.startsWith('/dyeing');

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      <div
        className="sidebar-logo"
        style={{ display: 'flex', alignItems: 'center', justifyContent: isCollapsed ? 'center' : 'space-between' }}
      >
        {!isCollapsed && (
          <div>
            <h1>Ganapathy Process</h1>
            <span>Dyeing Architect</span>
          </div>
        )}
        <button
          type="button"
          onClick={onToggle}
          className="sidebar-toggle-btn"
          style={{
            cursor: 'pointer',
            padding: '6px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
          title={isCollapsed ? 'Expand Sidebar' : 'Collapse Sidebar'}
        >
          {isCollapsed ? <Menu size={24} /> : <ChevronLeft size={24} />}
        </button>
      </div>

      <nav className="sidebar-nav" style={{ flex: 1, overflowY: 'auto' }}>
        {hasPermission('DyeingOverview', 'read') && (
          <NavLink to="/" end className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}>
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </NavLink>
        )}

        {hasPermission('DyeingOverview', 'read') && (
          <NavLink
            to="/custom-dashboard"
            className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}
          >
            <PieChart size={20} />
            <span>Custom Dashboard</span>
          </NavLink>
        )}

        {visibleEnquiryItems.length > 0 && (
          <div className={`sidebar-nav-group ${expanded === 'enquiry' ? 'open' : ''}`}>
            <button
              type="button"
              className={`sidebar-nav-item ${enquiryActive ? 'active' : ''}`}
              onClick={() => toggleAccordion('enquiry')}
            >
              <MessageSquare size={20} />
              <span>Enquiry</span>
              <ChevronDown size={16} className="dropdown-chevron" aria-hidden />
            </button>

            <div className="sidebar-sub-nav">
              {visibleEnquiryItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `sidebar-sub-item${isActive ? ' active' : ''}`}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {hasPermission('Orders', 'read') && (
          <NavLink to="/orders" className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}>
            <ClipboardList size={20} />
            <span>Order</span>
          </NavLink>
        )}

        {hasPermission('Enquiry', 'read') && (
          <NavLink
            to="/lot-management"
            className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}
          >
            <Package size={20} />
            <span>Lot Management</span>
          </NavLink>
        )}

        {hasPermission('Orders', 'read') && (
          <NavLink
            to="/job-section"
            className={({ isActive }) => `sidebar-nav-item${isActive ? ' active' : ''}`}
          >
            <Factory size={20} />
            <span>Job Section</span>
          </NavLink>
        )}

        {hasPermission('DyeingOverview', 'read') && (
          <NavLink
            to="/dyeing"
            className={({ isActive }) =>
              `sidebar-nav-item${isActive || location.pathname.startsWith('/dyeing') ? ' active' : ''}`
            }
          >
            <Factory size={20} />
            <span>Production</span>
          </NavLink>
        )}

        {visibleMasterItems.length > 0 && (
          <div className={`sidebar-nav-group ${expanded === 'master' ? 'open' : ''}`}>
            <button
              type="button"
              className={`sidebar-nav-item ${masterActive ? 'active' : ''}`}
              onClick={() => toggleAccordion('master')}
            >
              <Database size={20} />
              <span>Master</span>
              <ChevronDown size={16} className="dropdown-chevron" aria-hidden />
            </button>

            <div className="sidebar-sub-nav">
              {visibleMasterItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) => `sidebar-sub-item${isActive ? ' active' : ''}`}
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

      </nav>

      <div className={`sidebar-footer${isCollapsed ? ' sidebar-footer--collapsed' : ''}`}>
        {user && !isCollapsed && (
          <div className="sidebar-footer-user">
            <div className="sidebar-footer-user-avatar">
              <UserIcon size={16} />
            </div>
            <div style={{ minWidth: 0, overflow: 'hidden' }}>
              <div className="sidebar-footer-user-name">{user.username}</div>
              <div className="sidebar-footer-user-role">{user.role}</div>
            </div>
          </div>
        )}
        <button
          type="button"
          onClick={handleLogout}
          className={`sidebar-logout-btn${isCollapsed ? ' sidebar-logout-btn--collapsed' : ''}`}
          style={{ marginBottom: isCollapsed ? '0.5rem' : '0' }}
          title={isCollapsed ? 'Logout' : ''}
        >
          <LogOut size={isCollapsed ? 22 : 18} />
          {!isCollapsed && <span>Logout</span>}
        </button>

        {isCollapsed && <div className="sidebar-version-muted">v1.0</div>}
      </div>
    </aside>
  );
}
