import { X } from 'lucide-react';
import type { ReactNode } from 'react';

interface ModalProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  width?: string;
  icon?: ReactNode;
  children: ReactNode;
  footer?: ReactNode;
  overlayClassName?: string;
  contentClassName?: string;
}

export default function Modal({
  isOpen,
  onClose,
  title,
  subtitle,
  width,
  icon,
  children,
  footer,
  overlayClassName,
  contentClassName,
}: ModalProps) {
  if (!isOpen) return null;

  const overlayClass = ['modal-overlay', overlayClassName].filter(Boolean).join(' ');
  const contentClass = ['modal-content', contentClassName].filter(Boolean).join(' ');

  return (
    <div className={overlayClass} onClick={onClose}>
      <div
        className={contentClass}
        onClick={(e) => e.stopPropagation()}
        style={width ? { maxWidth: width } : {}}
      >
        <div className="modal-header">
          <div className="modal-header-leading">
            {icon ? <span className="modal-header-icon">{icon}</span> : null}
            <div className="modal-header-text">
              <h2 className="modal-title">{title}</h2>
              {subtitle ? <p className="modal-subtitle">{subtitle}</p> : null}
            </div>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="Close">
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">{children}</div>

        {footer && <div className="modal-footer">{footer}</div>}
      </div>
    </div>
  );
}
