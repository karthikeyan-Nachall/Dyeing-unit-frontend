import { useState, useEffect, useRef } from 'react';
import { Search, Bell, Settings, Moon, Sun, User, LogOut } from 'lucide-react';
import NotificationSidebar from './NotificationSidebar';
import { useAuth } from '../contexts/AuthContext';
import { enquiryService } from '../services/api';
import { Enquiry } from '../types/types';

import type { ReactNode } from 'react';

interface HeaderProps {
  title?: string;
  breadcrumbs?: { label: string; active?: boolean }[];
  searchPlaceholder?: string;
  onSearch?: (query: string) => void;
  showSearch?: boolean;
  /** Count badges, primary actions, etc. — rendered before the search field */
  toolbarBeforeSearch?: ReactNode;
}

export default function Header({
  title = '',
  breadcrumbs = [],
  searchPlaceholder = 'Search orders, batches...',
  onSearch,
  showSearch = true,
  toolbarBeforeSearch,
}: HeaderProps) {
  const { user, logout } = useAuth();
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);
  
  const [notifications, setNotifications] = useState<Enquiry[]>([]);
  const [hasUnread, setHasUnread] = useState(false);
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');

  useEffect(() => {
    // Handle clicking outside the settings dropdown
    const handleClickOutside = (event: MouseEvent) => {
      if (settingsRef.current && !settingsRef.current.contains(event.target as Node)) {
        setIsSettingsOpen(false);
      }
    };
    if (isSettingsOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isSettingsOpen]);

  useEffect(() => {
    // Apply theme on component mount/change
    if (isDarkMode) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  useEffect(() => {
    let interval: any;

    const fetchNotifications = async () => {
      // Only admins receive the notifications
      if (user?.role !== 'admin') return;

      try {
        const recentEnquiries = await enquiryService.getAll({
          order: ['createdAt DESC'],
          limit: 10,
        });

        if (recentEnquiries.length > 0) {
          setNotifications(recentEnquiries);
          
          const lastRead = localStorage.getItem('lastNotificationRead');
          const latestEnquiryDate = new Date(recentEnquiries[0].createdAt || 0).getTime();
          
          if (!lastRead || latestEnquiryDate > Number(lastRead)) {
            setHasUnread(true);
          }
        }
      } catch (err) {
        console.error('Failed to fetch notifications', err);
      }
    };

    fetchNotifications();
    interval = setInterval(fetchNotifications, 30000); // Poll every 30 seconds

    return () => clearInterval(interval);
  }, [user]);

  const handleNotificationClick = () => {
    setIsNotificationOpen(true);
    setHasUnread(false);
    if (notifications.length > 0) {
      localStorage.setItem('lastNotificationRead', new Date(notifications[0].createdAt || 0).getTime().toString());
    }
  };

  return (
    <header className="header">
      <div className="header-left">
        {title && <span className="header-brand">{title}</span>}
        {breadcrumbs.length > 0 && (
          <div className="header-breadcrumb">
            {breadcrumbs.map((b, i) => (
              <span key={i}>
                {i > 0 && <span className="separator"> › </span>}
                <span className={b.active ? 'active' : ''}>{b.label}</span>
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="header-right">
        {toolbarBeforeSearch ? (
          <div className="header-toolbar">{toolbarBeforeSearch}</div>
        ) : null}
        {showSearch && (
          <div className="header-search">
            <Search />
            <input
              type="text"
              placeholder={searchPlaceholder}
              onChange={(e) => onSearch?.(e.target.value)}
            />
          </div>
        )}
        <button
          type="button"
          className="header-icon-btn"
          title="Notifications"
          onClick={handleNotificationClick}
          style={{ position: 'relative' }}
        >
          <Bell className={hasUnread ? 'shake-animation' : ''} />
          {hasUnread && (
            <span style={{
              position: 'absolute',
              top: '6px',
              right: '8px',
              width: '8px',
              height: '8px',
              backgroundColor: '#ef4444',
              borderRadius: '50%',
              border: '2px solid white'
            }} />
          )}
        </button>
        <div className="header-settings-wrapper" ref={settingsRef} style={{ position: 'relative' }}>
          <button 
            className="header-icon-btn" 
            title="Settings"
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          >
            <Settings />
          </button>
          
          {isSettingsOpen && (
            <div style={{
              position: 'absolute',
              top: '45px',
              right: 0,
              width: '200px',
              background: 'var(--color-bg-white)',
              border: '1px solid var(--color-border)',
              borderRadius: '8px',
              boxShadow: 'var(--shadow-md)',
              zIndex: 1000,
              padding: '8px 0',
              display: 'flex',
              flexDirection: 'column'
            }}>
              <div style={{ padding: '8px 16px', borderBottom: '1px solid var(--color-border)', marginBottom: '4px' }}>
                <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{user?.username || 'User'}</div>
                <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{user?.role || 'Guest'}</div>
              </div>

              <button 
                onClick={() => { setIsDarkMode(!isDarkMode); setIsSettingsOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', background: 'none',
                  border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer', color: 'var(--color-text-primary)'
                }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
                <span style={{ fontSize: '13px', fontWeight: 500 }}>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              <button 
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', background: 'none',
                  border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer', color: 'var(--color-text-primary)'
                }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--color-bg)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <User size={16} />
                <span style={{ fontSize: '13px', fontWeight: 500 }}>My Profile</span>
              </button>

              <button 
                onClick={() => { logout(); setIsSettingsOpen(false); }}
                style={{
                  display: 'flex', alignItems: 'center', gap: '8px', padding: '10px 16px', background: 'none',
                  border: 'none', width: '100%', textAlign: 'left', cursor: 'pointer', color: 'var(--color-error)'
                }}
                onMouseOver={(e) => e.currentTarget.style.backgroundColor = 'var(--color-error-bg)'}
                onMouseOut={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
              >
                <LogOut size={16} />
                <span style={{ fontSize: '13px', fontWeight: 500 }}>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>

      <NotificationSidebar 
        isOpen={isNotificationOpen} 
        onClose={() => setIsNotificationOpen(false)} 
        notifications={notifications} 
      />
    </header>
  );
}
