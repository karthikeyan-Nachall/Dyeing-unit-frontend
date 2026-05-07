import { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';

import { cn } from '@/lib/utils';
import { ChevronDown, Search, X } from 'lucide-react';

export interface SelectOption {

  id: number;
  name: string;
  brandName?: string;
  code?: string;
}

interface SearchableItemSelectProps {
  options: SelectOption[];
  value: number;
  onChange: (id: number, name: string) => void;
  placeholder?: string;
  id?: string;
  onKeyDown?: (e: React.KeyboardEvent) => void;
  transparent?: boolean;
  disabled?: boolean;
}

export default function SearchableItemSelect({
  options,
  value,
  onChange,
  placeholder = 'Select item',
  id,
  onKeyDown,
  transparent = false,
  disabled = false,
}: SearchableItemSelectProps) {
  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState('');
  const [highlightIdx, setHighlightIdx] = useState(0);
  const [dropdownPos, setDropdownPos] = useState<{ top: number; left: number; width: number }>({ top: 0, left: 0, width: 280 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find((o) => o.id === value);

  const formatLabel = (opt: SelectOption) =>
    opt.brandName ? `${opt.name} (${opt.brandName})` : opt.name;

  const filtered = options.filter((o) => {
    const q = search.toLowerCase();
    return (
      o.name.toLowerCase().includes(q) ||
      (o.brandName && o.brandName.toLowerCase().includes(q)) ||
      (o.code && o.code.toLowerCase().includes(q))
    );
  });

  // Calculate dropdown position from the trigger button
  const updatePosition = useCallback(() => {
    if (triggerRef.current) {
      const rect = triggerRef.current.getBoundingClientRect();
      setDropdownPos({
        top: rect.bottom + 2,
        left: rect.left,
        width: Math.max(rect.width, 280),
      });
    }
  }, []);

  // Close on outside click (check both trigger and portal dropdown)
  useEffect(() => {
    if (!isOpen) return;
    const handler = (e: MouseEvent) => {
      const target = e.target as Node;
      if (
        triggerRef.current && !triggerRef.current.contains(target) &&
        dropdownRef.current && !dropdownRef.current.contains(target)
      ) {
        setIsOpen(false);
        setSearch('');
      }
    };
    document.addEventListener('mousedown', handler);
    return () => document.removeEventListener('mousedown', handler);
  }, [isOpen]);

  // Close on scroll of any parent (reposition would be complex, just close)
  useEffect(() => {
    if (!isOpen) return;
    const handler = () => {
      updatePosition();
    };
    window.addEventListener('scroll', handler, true);
    window.addEventListener('resize', handler);
    return () => {
      window.removeEventListener('scroll', handler, true);
      window.removeEventListener('resize', handler);
    };
  }, [isOpen, updatePosition]);

  // Focus search & position when opened
  useEffect(() => {
    if (isOpen) {
      updatePosition();
      setTimeout(() => searchInputRef.current?.focus(), 0);
      setHighlightIdx(0);
    }
  }, [isOpen, updatePosition]);

  // Scroll highlighted item into view
  useEffect(() => {
    if (isOpen && listRef.current) {
      const highlighted = listRef.current.children[highlightIdx] as HTMLElement;
      if (highlighted) {
        highlighted.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [highlightIdx, isOpen]);

  const handleSelect = useCallback(
    (opt: SelectOption) => {
      onChange(opt.id, opt.name);
      setIsOpen(false);
      setSearch('');
    },
    [onChange]
  );

  const handleSearchKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHighlightIdx((prev) => Math.min(prev + 1, filtered.length - 1));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setHighlightIdx((prev) => Math.max(prev - 1, 0));
    } else if (e.key === 'Enter') {
      e.preventDefault();
      if (filtered[highlightIdx]) {
        handleSelect(filtered[highlightIdx]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
      setSearch('');
    }
  };

  const handleTriggerKeyDown = (e: React.KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      setIsOpen(true);
    } else if (onKeyDown) {
      onKeyDown(e);
    }
  };

  return (
    <div className="sis-container">
      {/* Trigger */}
      <button
        type="button"
        className={cn(
          "sis-trigger flex w-full items-center justify-between whitespace-nowrap outline-none disabled:cursor-not-allowed disabled:opacity-50",
          "h-11 px-4 py-2.5 font-sans text-base text-slate-900 bg-slate-50/50 border-1.5 border-slate-200 rounded-lg cursor-pointer transition-all duration-[260ms] ease-out",
          "hover:border-teal-500/40 hover:bg-white focus:border-teal-600 focus:bg-white focus:ring-4 focus:ring-teal-500/10 focus:shadow-sm",
          isOpen && "border-teal-600 bg-white ring-4 ring-teal-500/10",
          transparent && "bg-transparent border-none h-full px-2"
        )}
        id={id}
        ref={triggerRef}
        onClick={() => setIsOpen(!isOpen)}
        onKeyDown={handleTriggerKeyDown}
        style={{
          opacity: disabled ? 0.6 : undefined,
          cursor: disabled ? 'not-allowed' : undefined,
        }}
        disabled={disabled}
        title={selectedOption ? formatLabel(selectedOption) : placeholder}
      >
        {selectedOption ? (
          <span className="sis-trigger-text text-left flex-1 overflow-hidden text-ellipsis whitespace-nowrap">
            <span className="sis-item-name font-medium">{selectedOption.name}</span>
            {selectedOption.brandName && (
              <span className="sis-item-brand text-slate-400 text-xs ml-2">({selectedOption.brandName})</span>
            )}
          </span>
        ) : (
          <span className="sis-placeholder text-slate-400 text-left flex-1">{placeholder}</span>
        )}
        <ChevronDown className={cn("h-4 w-4 shrink-0 text-slate-400 transition-transform duration-[260ms] ease-out", isOpen && "rotate-180")} />
      </button>

      {/* Dropdown via Portal — renders at body level to avoid overflow clipping */}
      {isOpen && createPortal(
        <div
          ref={dropdownRef}
          className="sis-dropdown"
          style={{
            position: 'fixed',
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: dropdownPos.width,
          }}
        >
          <div className="sis-search-wrap">
            <input
              ref={searchInputRef}
              className="sis-search-input"
              type="text"
              placeholder="Search by name or brand..."
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setHighlightIdx(0);
              }}
              onKeyDown={handleSearchKeyDown}
            />
          </div>
          <div className="sis-options" ref={listRef}>
            {filtered.length === 0 ? (
              <div className="sis-no-results">No results found</div>
            ) : (
              filtered.map((opt, idx) => (
                <div
                  key={opt.id}
                  className={`sis-option ${idx === highlightIdx ? 'sis-option-highlighted' : ''} ${opt.id === value ? 'sis-option-selected' : ''}`}
                  onClick={() => handleSelect(opt)}
                  onMouseEnter={() => setHighlightIdx(idx)}
                >
                  <span className="sis-option-name">{opt.name}</span>
                  {opt.brandName && (
                    <span className="sis-option-brand">({opt.brandName})</span>
                  )}
                </div>
              ))
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}
