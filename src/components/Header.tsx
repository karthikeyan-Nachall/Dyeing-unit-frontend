import { useState, useEffect, useRef, useCallback } from 'react';
import { Search, Bell, Settings, Moon, Sun, User, LogOut } from 'lucide-react';
import NotificationSidebar from './NotificationSidebar';
import { useAuth } from '../contexts/AuthContext';
import { enquiryService } from '../services/api';
import { Enquiry } from '../types/types';
import {
  ENQUIRY_CREATED_EVENT,
  ENQUIRY_BUMP_STORAGE_KEY,
} from '../lib/enquiryNotificationEvents';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';

export interface HeaderBreadcrumbItem {
  label: string;
  active?: boolean;
  onClick?: () => void;
}

interface HeaderProps {
  title?: string;
  breadcrumbs?: HeaderBreadcrumbItem[];
  searchPlaceholder?: string;
  onSearch?: (query: string) => void;
  showSearch?: boolean;
  /** Count badges, primary actions, etc. — rendered before the search field */
  toolbarBeforeSearch?: ReactNode;
  /** Extra controls on the right (e.g. print, status) before notifications */
  actions?: ReactNode;
}

function mergeById(primary: Enquiry[], extras: Enquiry[]): Enquiry[] {
  const seen = new Set<number>();
  const out: Enquiry[] = [];
  for (const e of [...extras, ...primary]) {
    const id = e.id;
    if (id == null || seen.has(id)) continue;
    seen.add(id);
    out.push(e);
  }
  return out.slice(0, 15);
}

function countUnreadSince(notifications: Enquiry[], lastReadMs: number): number {
  return notifications.filter((n) => {
    const t = new Date(n.createdAt || 0).getTime();
    return t > lastReadMs;
  }).length;
}

export default function Header({
  title = '',
  breadcrumbs = [],
  searchPlaceholder = 'Search orders, batches...',
  onSearch,
  showSearch = true,
  toolbarBeforeSearch,
  actions,
}: HeaderProps) {
  const { user, logout, hasPermission } = useAuth();
  const [isNotificationOpen, setIsNotificationOpen] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const settingsRef = useRef<HTMLDivElement>(null);

  const [notifications, setNotifications] = useState<Enquiry[]>([]);
  const [optimistic, setOptimistic] = useState<Enquiry[]>([]);
  const [isDarkMode, setIsDarkMode] = useState(() => localStorage.getItem('theme') === 'dark');

  const canShowEnquiryNotifications =
    !!user && (user.role === 'admin' || hasPermission('Enquiry', 'read'));

  const lastReadMs = () => {
    const raw = localStorage.getItem('lastNotificationRead');
    return raw ? Number(raw) : 0;
  };

  const mergedNotifications = mergeById(notifications, optimistic);
  const unreadCount = countUnreadSince(mergedNotifications, lastReadMs());
  const hasUnread = unreadCount > 0;

  useEffect(() => {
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
    if (isDarkMode) {
      document.documentElement.setAttribute('data-theme', 'dark');
      localStorage.setItem('theme', 'dark');
    } else {
      document.documentElement.removeAttribute('data-theme');
      localStorage.setItem('theme', 'light');
    }
  }, [isDarkMode]);

  const fetchNotifications = useCallback(async () => {
    if (!canShowEnquiryNotifications) return;

    try {
      const recentEnquiries = await enquiryService.getAll({
        order: ['createdAt DESC'],
        limit: 10,
      });
      console.log('[Header] enquiry notifications fetched:', recentEnquiries?.length);
      setNotifications(recentEnquiries || []);
    } catch (err) {
      console.error('[Header] Failed to fetch notifications', err);
    }
  }, [canShowEnquiryNotifications]);

  useEffect(() => {
    if (!canShowEnquiryNotifications) return;

    fetchNotifications();
    const interval = setInterval(fetchNotifications, 30000);
    return () => clearInterval(interval);
  }, [canShowEnquiryNotifications, fetchNotifications]);

  const onEnquiryCreated = useCallback(
    (e: Event) => {
      const ce = e as CustomEvent<{ enquiry?: Enquiry }>;
      const enq = ce.detail?.enquiry;
      if (enq && (enq.customerName || enq.email)) {
        const withId: Enquiry = {
          ...enq,
          id: enq.id ?? -Date.now(),
          createdAt: enq.createdAt || new Date().toISOString(),
        } as Enquiry;
        setOptimistic((prev) => [withId, ...prev].slice(0, 5));
      }
      fetchNotifications();
    },
    [fetchNotifications]
  );

  useEffect(() => {
    if (!canShowEnquiryNotifications) return;

    window.addEventListener(ENQUIRY_CREATED_EVENT, onEnquiryCreated as EventListener);
    const onStorage = (ev: StorageEvent) => {
      if (ev.key === ENQUIRY_BUMP_STORAGE_KEY) {
        fetchNotifications();
      }
    };
    window.addEventListener('storage', onStorage);
    return () => {
      window.removeEventListener(ENQUIRY_CREATED_EVENT, onEnquiryCreated as EventListener);
      window.removeEventListener('storage', onStorage);
    };
  }, [canShowEnquiryNotifications, onEnquiryCreated, fetchNotifications]);

  const handleNotificationClick = () => {
    setIsNotificationOpen(true);
    setOptimistic([]);
    if (mergedNotifications.length > 0) {
      const latest = new Date(mergedNotifications[0].createdAt || 0).getTime();
      localStorage.setItem('lastNotificationRead', String(latest));
    } else {
      localStorage.setItem('lastNotificationRead', String(Date.now()));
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
                {b.onClick && !b.active ? (
                  <button
                    type="button"
                    className="header-breadcrumb-link"
                    onClick={b.onClick}
                  >
                    {b.label}
                  </button>
                ) : (
                  <span className={b.active ? 'active' : ''}>{b.label}</span>
                )}
              </span>
            ))}
          </div>
        )}
      </div>

      <div className="header-right">
        {actions ? <div className="header-actions">{actions}</div> : null}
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
        {canShowEnquiryNotifications && (
          <button
            type="button"
            className="header-icon-btn"
            title="Notifications"
            onClick={handleNotificationClick}
            style={{ position: 'relative' }}
          >
            <Bell className={hasUnread ? 'bell-shake-subtle' : ''} />
            {unreadCount > 0 && (
              <span className="header-notification-badge">
                {unreadCount > 9 ? '9+' : unreadCount}
              </span>
            )}
          </button>
        )}

        <div className={cn('header-settings-wrapper', isSettingsOpen && 'is-open')} ref={settingsRef}>
          <button
            type="button"
            className="header-icon-btn"
            title="Settings"
            onClick={() => setIsSettingsOpen(!isSettingsOpen)}
          >
            <Settings className={cn('header-settings-gear', isSettingsOpen && 'header-settings-gear--open')} />
          </button>

          {isSettingsOpen && (
            <div className="header-settings-dropdown" role="menu">
              <div className="header-settings-dropdown__user">
                <div style={{ fontWeight: 600, color: 'var(--color-text-primary)' }}>{user?.username || 'User'}</div>
                <div style={{ fontSize: '11px', color: 'var(--color-text-muted)' }}>{user?.role || 'Guest'}</div>
              </div>

              <button
                type="button"
                className="header-settings-dropdown__action"
                onClick={() => {
                  setIsDarkMode(!isDarkMode);
                  setIsSettingsOpen(false);
                }}
              >
                {isDarkMode ? <Sun size={16} /> : <Moon size={16} />}
                <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
              </button>

              <button type="button" className="header-settings-dropdown__action">
                <User size={16} />
                <span>My Profile</span>
              </button>

              <button
                type="button"
                className="header-settings-dropdown__action header-settings-dropdown__action--danger"
                onClick={() => {
                  logout();
                  setIsSettingsOpen(false);
                }}
              >
                <LogOut size={16} />
                <span>Logout</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {canShowEnquiryNotifications && (
        <NotificationSidebar
          isOpen={isNotificationOpen}
          onClose={() => setIsNotificationOpen(false)}
          notifications={mergedNotifications}
        />
      )}
    </header>
  );
}
