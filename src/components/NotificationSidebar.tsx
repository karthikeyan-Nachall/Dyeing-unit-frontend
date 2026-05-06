import React, { useEffect, useRef } from 'react';
import { X, ExternalLink } from 'lucide-react';
import { Enquiry, ENQUIRY_PRIORITY, ENQUIRY_STATUS } from '../types/types';
import { useNavigate } from 'react-router-dom';

interface NotificationSidebarProps {
  isOpen: boolean;
  onClose: () => void;
  notifications: Enquiry[];
}

export default function NotificationSidebar({ isOpen, onClose, notifications }: NotificationSidebarProps) {
  const sidebarRef = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();

  // Close on outside click
  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (sidebarRef.current && !sidebarRef.current.contains(event.target as Node)) {
        onClose();
      }
    };

    if (isOpen) {
      // Small timeout to prevent the immediate click from closing it
      setTimeout(() => document.addEventListener('mousedown', handleClickOutside), 10);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
    };
  }, [isOpen, onClose]);

  const handleNotificationClick = () => {
    navigate('/enquiry-management');
    onClose();
  };

  return (
    <>
      {/* Backdrop overlay */}
      <div 
        style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(0, 0, 0, 0.4)',
          zIndex: 9998,
          opacity: isOpen ? 1 : 0,
          visibility: isOpen ? 'visible' : 'hidden',
          transition: 'opacity 0.3s ease, visibility 0.3s ease',
        }}
      />
      {/* Sidebar Panel */}
      <div
        ref={sidebarRef}
        style={{
          position: 'fixed',
          top: 0,
          right: isOpen ? 0 : '-400px', // Slide in/out
          width: '380px',
          height: '100%',
          backgroundColor: '#fff',
          boxShadow: '-4px 0 15px rgba(0, 0, 0, 0.1)',
          zIndex: 9999,
          transition: 'right 0.3s ease',
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '20px',
          borderBottom: '1px solid #e5e7eb',
          backgroundColor: '#f8fafc'
        }}>
          <h2 style={{ fontSize: '18px', fontWeight: 600, color: '#1e293b', margin: 0 }}>Notifications</h2>
          <button 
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
                  onClick={handleNotificationClick}
                  style={{
                    padding: '16px',
                    borderRadius: '8px',
                    backgroundColor: '#fff',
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
    </>
  );
}
