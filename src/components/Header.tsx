import type { ReactNode } from 'react';
import { Search, Bell, Settings } from 'lucide-react';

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
        <button type="button" className="header-icon-btn" title="Notifications">
          <Bell />
        </button>
        <button type="button" className="header-icon-btn" title="Settings">
          <Settings />
        </button>
      </div>
    </header>
  );
}
