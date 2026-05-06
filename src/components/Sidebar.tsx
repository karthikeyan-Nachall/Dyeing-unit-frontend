import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Users,
  ClipboardList,
  FlaskConical,
  Droplets,
  Palette,
  TestTubes,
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
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/types/user';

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
  { to: '/dyeing/config', label: 'Config', icon: Settings, module: 'Masters' },
  { to: '/user-management', label: 'User Management', icon: Shield, module: 'User' },
];

const labItems = [
  { to: '/chemical-usage', label: 'Process Usage', icon: Beaker, module: 'Lab' },
];

const dyeingItems = [
  { to: '/dyeing', label: 'Data Entry', icon: Table2, module: 'DyeingOverview' },
];

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

export default function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const [masterOpen, setMasterOpen] = useState(false);
  const [labOpen, setLabOpen] = useState(false);
  const [dyeingOpen, setDyeingOpen] = useState(false);
  const { user, logout, hasRole, hasPermission } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Filter nav items based on user permissions
  const visibleDyeingItems = dyeingItems.filter(item =>
    hasPermission('DyeingOverview', 'read')
  );

  const visibleMasterItems = masterItems.filter(item =>
    hasPermission(item.module as any, 'read')
  );

  const visibleLabItems = labItems.filter(item =>
    hasPermission('Lab', 'read')
  );

  // Auto-expand menus if any sub-item is active
  useEffect(() => {
    if (masterItems.some(item => location.pathname === item.to)) {
      setMasterOpen(true);
    }
    if (labItems.some(item => location.pathname === item.to || location.pathname.startsWith('/chemical-usage'))) {
      setLabOpen(true);
    }
    if (dyeingItems.some(item => location.pathname === item.to || location.pathname.startsWith('/dyeing'))) {
      setDyeingOpen(true);
    }
  }, [location.pathname]);

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      <div className="sidebar-logo" style={{ display: 'flex', alignItems: 'center', justifyContent: isCollapsed ? 'center' : 'space-between' }}>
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
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {isCollapsed ? <Menu size={24} /> : <ChevronLeft size={24} />}
        </button>
      </div>

      <nav className="sidebar-nav" style={{ flex: 1, overflowY: 'auto' }}>
        {hasPermission('DyeingOverview', 'read') && (
          <NavLink
            to="/"
            end
            className={({ isActive }) =>
              `sidebar-nav-item${isActive ? ' active' : ''}`
            }
          >
            <LayoutDashboard size={20} />
            <span>Dashboard</span>
          </NavLink>
        )}

        {hasPermission('Orders', 'read') && (
          <NavLink
            to="/orders"
            className={({ isActive }) =>
              `sidebar-nav-item${isActive ? ' active' : ''}`
            }
          >
            <ClipboardList size={20} />
            <span>Order</span>
          </NavLink>
        )}

        {hasPermission('Enquiry', 'read') && (
          <NavLink
            to="/enquiry-management"
            className={({ isActive }) =>
              `sidebar-nav-item${isActive ? ' active' : ''}`
            }
          >
            <MessageSquare size={20} />
            <span>Enquiry</span>
          </NavLink>
        )}

        {/* Master Dropdown */}
        {visibleMasterItems.length > 0 && (
          <div className={`sidebar-nav-group ${masterOpen ? 'open' : ''}`}>
            <button
              className={`sidebar-nav-item ${masterItems.some(item => location.pathname === item.to) ? 'active' : ''}`}
              onClick={() => setMasterOpen(!masterOpen)}
            >
              <Database size={20} />
              <span>Master</span>
              <ChevronDown size={16} className="dropdown-chevron" />
            </button>

            <div className="sidebar-sub-nav">
              {visibleMasterItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `sidebar-sub-item${isActive ? ' active' : ''}`
                    }
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {/* Lab Dropdown */}
        {visibleLabItems.length > 0 && (
          <div className={`sidebar-nav-group ${labOpen ? 'open' : ''}`}>
            <button
              className={`sidebar-nav-item ${labItems.some(item => location.pathname === item.to) ? 'active' : ''}`}
              onClick={() => setLabOpen(!labOpen)}
            >
              <Beaker size={20} />
              <span>Process / MLR</span>
              <ChevronDown size={16} className="dropdown-chevron" />
            </button>

            <div className="sidebar-sub-nav">
              {visibleLabItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    className={({ isActive }) =>
                      `sidebar-sub-item${isActive ? ' active' : ''}`
                    }
                  >
                    <Icon size={18} />
                    <span>{item.label}</span>
                  </NavLink>
                );
              })}
            </div>
          </div>
        )}

        {hasPermission('RateCalculator', 'read') && (
          <NavLink
            to="/rate-calculator"
            className={({ isActive }) =>
              `sidebar-nav-item${isActive ? ' active' : ''}`
            }
          >
            <Calculator size={20} />
            <span>Rate Calculator</span>
          </NavLink>
        )}

        {/* Dyeing Unit Dropdown */}
        {visibleDyeingItems.length > 0 && (
          <div className={`sidebar-nav-group ${dyeingOpen ? 'open' : ''}`}>
            <button
              className={`sidebar-nav-item ${dyeingItems.some(item => location.pathname === item.to) || location.pathname.startsWith('/dyeing') ? 'active' : ''}`}
              onClick={() => setDyeingOpen(!dyeingOpen)}
            >
              <Factory size={20} />
              <span>Production</span>
              <ChevronDown size={16} className="dropdown-chevron" />
            </button>

            <div className="sidebar-sub-nav">
              {visibleDyeingItems.map((item) => {
                const Icon = item.icon;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end={item.to === '/dyeing'}
                    className={({ isActive }) =>
                      `sidebar-sub-item${isActive ? ' active' : ''}`
                    }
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
          title={isCollapsed ? "Logout" : ""}
        >
          <LogOut size={isCollapsed ? 22 : 18} />
          {!isCollapsed && <span>Logout</span>}
        </button>

        {isCollapsed && <div className="sidebar-version-muted">v1.0</div>}
      </div>
    </aside>
  );
}
