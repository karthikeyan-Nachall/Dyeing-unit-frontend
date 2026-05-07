import React, { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X, ExternalLink } from 'lucide-react';
import { Enquiry, ENQUIRY_PRIORITY, ENQUIRY_STATUS } from '../types/types';
import { useNavigate } from 'react-router-dom';

const NOTIFICATION_Z_BACKDROP = 10050;
const NOTIFICATION_Z_PANEL = 10051;

interface NotificationSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: Enquiry[];
}

export default function NotificationSidebar({ isOpen, onClose, notifications }: NotificationSidebarProps) {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      const t = window.setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 10);
      return () => {
        window.clearTimeout(t);
        document.removeEventListener('mousedown', handleClickOutside);
      };
    }
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  const handleNotificationClick = () => {
    navigate('/enquiry-management');
    onClose();
  };

  if (!isOpen || typeof document === 'undefined') {
    return null;
  }

  return createPortal(
    <>
      <div
        className="notification-sidebar-backdrop notification-sidebar-backdrop--visible"
        onClick={onClose}
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.4)',
          zIndex: NOTIFICATION_Z_BACKDROP,
          opacity: 1,
          visibility: 'visible',
          transition: 'opacity 0.3s ease, visibility 0.3s ease',
        }}
        aria-hidden
      />
      <div
        ref={sidebarRef}
        className="notification-sidebar-panel notification-sidebar-panel--open"
        style={{
          position: 'fixed',
          top: 0,
          right: 0,
          width: '380px',
          height: '100%',
          maxHeight: '100dvh',
          backgroundColor: 'var(--color-bg-white, #fff)',
          boxShadow:
            '-8px 0 32px -8px rgba(31, 111, 120, 0.18), -2px 0 12px rgba(15, 23, 42, 0.06)',
          zIndex: NOTIFICATION_Z_PANEL,
          display: 'flex',
          flexDirection: 'column',
        }}
        role="dialog"
        aria-label="Notifications"
      >
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '20px',
          borderBottom: '1px solid var(--color-border, #e5e7eb)',
          backgroundColor: 'var(--color-bg, #f8fafc)'
        }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: 'var(--color-text-primary, #1e293b)', margin: 0 }}>Notifications</h2>
          <button
            type="button"
            onClick={onClose}
            style={{
              background: 'none',
              border: 'none',
              cursor: 'pointer',
              color: '#64748b',
              padding: '4px',
              borderRadius: '4px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
            }}
          >
            <X size={20} />
          </button>
        </div>

        <div style={{ flex: 1, overflowY: 'auto', padding: '16px' }}>
          {notifications.length === 0 ? (
            <div style={{ textAlign: 'center', color: '#94a3b8', padding: '40px 20px', fontSize: '14px' }}>
              No new notifications.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {notifications.map((enquiry) => (
                <div
                  key={enquiry.id}
                  role="button"
                  tabIndex={0}
                  onClick={handleNotificationClick}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      handleNotificationClick();
                    }
                  }}
                  style={{
                    padding: '16px',
                    borderRadius: '8px',
                    backgroundColor: 'var(--color-bg-white, #fff)',
                    border: '1px solid #e2e8f0',
                    cursor: 'pointer',
                    transition: 'border-color 0.2s, box-shadow 0.2s',
                    position: 'relative'
                  }}
                  onMouseOver={(e) => {
                    e.currentTarget.style.borderColor = '#93c5fd';
                    e.currentTarget.style.boxShadow = '0 2px 4px rgba(0,0,0,0.05)';
                  }}
                  onMouseOut={(e) => {
                    e.currentTarget.style.borderColor = '#e2e8f0';
                    e.currentTarget.style.boxShadow = 'none';
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '8px' }}>
                    <div style={{ fontWeight: 600, color: '#0f172a', fontSize: '14px' }}>
                      {enquiry.customerName}
                    </div>
                    <span style={{ fontSize: '10px', color: '#64748b' }}>
                      {new Date(enquiry.createdAt || '').toLocaleDateString()}
                    </span>
                  </div>

                  <div style={{ display: 'flex', gap: '8px', marginBottom: '8px' }}>
                    <span style={{
                      fontSize: '11px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: enquiry.priority === 3 ? '#fee2e2' :
                                       enquiry.priority === 2 ? '#fef3c7' : '#e0f2fe',
                      color: enquiry.priority === 3 ? '#991b1b' :
                             enquiry.priority === 2 ? '#92400e' : '#075985',
                      fontWeight: 500
                    }}>
                      Priority: {ENQUIRY_PRIORITY[enquiry.priority as keyof typeof ENQUIRY_PRIORITY] || enquiry.priority}
                    </span>
                    <span style={{
                      fontSize: '11px',
                      padding: '2px 6px',
                      borderRadius: '4px',
                      backgroundColor: enquiry.status === 0 ? '#dcfce7' :
                                       enquiry.status === 1 ? '#fef3c7' :
                                       enquiry.status === 2 ? '#fee2e2' : '#e2e8f0',
                      color: enquiry.status === 0 ? '#166534' :
                             enquiry.status === 1 ? '#92400e' :
                             enquiry.status === 2 ? '#991b1b' : '#475569',
                      fontWeight: 500
                    }}>
                      {ENQUIRY_STATUS[enquiry.status as keyof typeof ENQUIRY_STATUS] || enquiry.status}
                    </span>
                  </div>

                  <div style={{ fontSize: '12px', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                    <span>New enquiry submitted</span>
                    <ExternalLink size={14} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </>,
    document.body
  );
}
