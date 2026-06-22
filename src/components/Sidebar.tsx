import { useState, useEffect } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import {
  LayoutDashboard,
  Plus,
  MessageSquare,
  ClipboardList,
  Truck,
  BarChart3,
  Settings,
  Package,
  LogOut,
  User as UserIcon,
  Menu,
  ChevronLeft,
} from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { useCompanySettings } from '@/contexts/CompanySettingsContext';

interface SidebarProps {
  isCollapsed: boolean;
  onToggle: () => void;
}

const mainItems = [
  { to: '/', label: 'Dashboard', icon: LayoutDashboard, module: 'DyeingOverview', end: true },
  { to: '/enquiry/new', label: 'New Enquiry', icon: Plus, module: 'Enquiry' },
  { to: '/enquiry', label: 'Enquiry', icon: MessageSquare, module: 'Enquiry' },
  { to: '/orders', label: 'Orders', icon: ClipboardList, module: 'Orders' },
  { to: '/lot-management', label: 'Lot Management', icon: Package, module: 'Enquiry' },
  { to: '/delivery', label: 'Delivery', icon: Truck, module: 'Orders' },
  { to: '/reports', label: 'Reports', icon: BarChart3, module: 'DyeingOverview' },
  { to: '/settings', label: 'Settings', icon: Settings, module: 'Masters' },
];

export default function Sidebar({ isCollapsed, onToggle }: SidebarProps) {
  const location = useLocation();
  const navigate = useNavigate();
  const { user, logout, hasPermission } = useAuth();
  const { settings: companySettings } = useCompanySettings();

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const visibleItems = mainItems.filter((item) => hasPermission(item.module, 'read'));

  const isActive = (to: string, end?: boolean) => {
    if (end) return location.pathname === to;
    if (to === '/enquiry') {
      return location.pathname === '/enquiry' || location.pathname.startsWith('/enquiry/');
    }
    return location.pathname === to || location.pathname.startsWith(`${to}/`);
  };

  useEffect(() => {
    /* keep sidebar state in sync — no accordion groups */
  }, [location.pathname]);

  return (
    <aside className={`sidebar ${isCollapsed ? 'collapsed' : ''}`}>
      <div
        className="sidebar-logo"
        style={{ display: 'flex', alignItems: 'center', justifyContent: isCollapsed ? 'center' : 'space-between' }}
      >
        {!isCollapsed && (
          <div>
            <h1>{companySettings.companyName}</h1>
            <span>{companySettings.tagline || 'Dyeing Architect'}</span>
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
        {visibleItems.map((item) => {
          const Icon = item.icon;
          const active = isActive(item.to, item.end);
          return (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              className={() => `sidebar-nav-item${active ? ' active' : ''}`}
            >
              <Icon size={20} />
              <span>{item.label}</span>
            </NavLink>
          );
        })}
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
