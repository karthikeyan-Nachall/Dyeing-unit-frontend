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
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import type { UserRole } from '@/types/user';

const masterItems = [
  { to: '/customers', label: 'Customer Master', icon: Users },
  { to: '/brands', label: 'Brand Master', icon: Tag },
  { to: '/chemicals', label: 'Chemical Master', icon: FlaskConical },
  { to: '/dyes', label: 'Dye Master', icon: Droplets },
  { to: '/colors', label: 'Color Master', icon: Palette },
  { to: '/process-stages', label: 'Process Stages', icon: ListOrdered },
  { to: '/dyeing/config', label: 'Config', icon: Settings },
  { to: '/dyeing/users', label: 'User Management', icon: Users },
];

const labItems = [
  { to: '/labs', label: 'Lab Master', icon: TestTubes },
  { to: '/chemical-usage', label: 'Process Usage', icon: Beaker },
];

const dyeingItems = [
  { to: '/dyeing', label: 'Data Entry', icon: Table2, roles: ['admin', 'data_entry'] as const },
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
  const { user, logout, hasRole } = useAuth();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  // Filter dyeing nav items based on user role
  const visibleDyeingItems = dyeingItems.filter(item =>
    user && (item.roles as readonly UserRole[]).some(role => hasRole(role))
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
          onClick={onToggle}
          style={{
            background: 'none',
            border: 'none',
            cursor: 'pointer',
            color: 'var(--color-primary)',
            padding: '4px',
            borderRadius: '4px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}
          title={isCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
        >
          {isCollapsed ? <Menu size={24} /> : <ChevronLeft size={24} />}
        </button>
      </div>

      <nav className="sidebar-nav" style={{ flex: 1, overflowY: 'auto' }}>
        {hasRole('admin') && (
          <>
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

            <NavLink
              to="/orders"
              className={({ isActive }) =>
                `sidebar-nav-item${isActive ? ' active' : ''}`
              }
            >
              <ClipboardList size={20} />
              <span>Order Management</span>
            </NavLink>

            {/* Master Dropdown */}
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
                {masterItems.map((item) => {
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

            {/* Lab Dropdown */}
            <div className={`sidebar-nav-group ${labOpen ? 'open' : ''}`}>
              <button
                className={`sidebar-nav-item ${labItems.some(item => location.pathname === item.to) ? 'active' : ''}`}
                onClick={() => setLabOpen(!labOpen)}
              >
                <TestTubes size={20} />
                <span>Lab</span>
                <ChevronDown size={16} className="dropdown-chevron" />
              </button>

              <div className="sidebar-sub-nav">
                {labItems.map((item) => {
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

            <NavLink
              to="/rate-calculator"
              className={({ isActive }) =>
                `sidebar-nav-item${isActive ? ' active' : ''}`
              }
            >
              <Calculator size={20} />
              <span>Rate Calculator</span>
            </NavLink>
          </>
        )}

        {/* Dyeing Unit Dropdown */}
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
      </nav>

      <div style={{ padding: isCollapsed ? '1rem 0' : '1rem', borderTop: '1px solid #e5e7eb', marginTop: 'auto' }}>
        {user && !isCollapsed && (
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', marginBottom: '1rem', backgroundColor: '#f9fafb', padding: '0.75rem', borderRadius: '0.5rem' }}>
            <div style={{ backgroundColor: '#2563eb', color: 'white', padding: '0.5rem', borderRadius: '9999px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <UserIcon size={16} />
            </div>
            <div style={{ minWidth: 0, overflow: 'hidden' }}>
              <div style={{ fontWeight: 500, fontSize: '0.875rem', color: '#111827', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                {user.username}
              </div>
              <div style={{ fontSize: '0.75rem', color: '#6b7280', textTransform: 'capitalize' }}>
                {user.role}
              </div>
            </div>
          </div>
        )}
        <button
          onClick={handleLogout}
          style={{
            width: '100%',
            display: 'flex',
            alignItems: 'center',
            justifyContent: isCollapsed ? 'center' : 'flex-start',
            gap: '0.75rem',
            padding: '0.5rem 0.75rem',
            borderRadius: '0.5rem',
            fontSize: '0.875rem',
            fontWeight: 500,
            color: '#374151',
            border: 'none',
            backgroundColor: 'transparent',
            cursor: 'pointer',
            transition: 'background-color 0.2s',
            marginBottom: isCollapsed ? '0.5rem' : '0'
          }}
          onMouseOver={(e) => {
            e.currentTarget.style.backgroundColor = '#fee2e2';
            e.currentTarget.style.color = '#dc2626';
          }}
          onMouseOut={(e) => {
            e.currentTarget.style.backgroundColor = 'transparent';
            e.currentTarget.style.color = '#374151';
          }}
          title={isCollapsed ? "Logout" : ""}
        >
          <LogOut size={isCollapsed ? 22 : 18} />
          {!isCollapsed && <span>Logout</span>}
        </button>

        {isCollapsed && (
          <div style={{
            textAlign: 'center',
            fontSize: '0.75rem',
            color: '#94a3b8',
            marginTop: '1rem',
            paddingTop: '0.5rem'
          }}>
            v1.0
          </div>
        )}
      </div>
    </aside>
  );
}
