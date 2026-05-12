import React, { useState, useRef, useEffect, useCallback } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown, Check } from 'lucide-react';
import { cn } from '@/lib/utils';

export interface SelectOption<T extends string | number = string | number> {
  value: T;
  label: string;
}

export interface SelectProps<T extends string | number = string | number> {
  options: SelectOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  placeholder?: string;
  className?: string;
  disabled?: boolean;
  transparent?: boolean;
  footer?: React.ReactNode;
}

export function Select<T extends string | number>({
  options,
  value,
  onValueChange,
  placeholder = "Select option",
  className,
  disabled,
  transparent,
  footer
}: SelectProps<T>) {

  const [isOpen, setIsOpen] = useState(false);
  const [dropdownPos, setDropdownPos] = useState({ top: 0, left: 0, width: 0 });
  const containerRef = useRef<HTMLDivElement>(null);
  const dropdownRef = useRef<HTMLDivElement>(null);

  const selectedOption = options.find(opt => opt.value === value);

  const updatePosition = useCallback(() => {
    if (containerRef.current) {
      const rect = containerRef.current.getBoundingClientRect();
      setDropdownPos({
        top: rect.bottom + window.scrollY + 6,
        left: rect.left + window.scrollX,
        width: rect.width
      });
    }
  }, []);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      const target = event.target as Node;
      const isInsideContainer = containerRef.current && containerRef.current.contains(target);
      const isInsideDropdown = dropdownRef.current && dropdownRef.current.contains(target);
      
      if (!isInsideContainer && !isInsideDropdown) {
        setIsOpen(false);
      }
    };

    if (isOpen) {
      updatePosition();
      document.addEventListener('mousedown', handleClickOutside);
      window.addEventListener('scroll', updatePosition, true);
      window.addEventListener('resize', updatePosition);
    }

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [isOpen, updatePosition]);

  const handleSelect = (optionValue: T) => {
    onValueChange(optionValue);
    setIsOpen(false);
  };


  const handleTriggerClick = (e: React.MouseEvent) => {
    e.stopPropagation();
    if (!disabled) {
      setIsOpen(!isOpen);
    }
  };

  return (
    <div className={cn("premium-select-container", className, disabled && "disabled", transparent && "transparent")} ref={containerRef}>
      <div 
        className={cn("premium-select-trigger", isOpen && "open")} 
        onClick={handleTriggerClick}
      >
        <span className={cn("selected-value", !selectedOption && "placeholder")}>
          {selectedOption ? selectedOption.label : placeholder}
        </span>
        <ChevronDown size={16} className={cn("transition-transform", isOpen && "rotate-180")} />
      </div>

      {isOpen && createPortal(
        <div 
          ref={dropdownRef}
          className="premium-select-dropdown"
          style={{
            position: 'absolute',
            top: dropdownPos.top,
            left: dropdownPos.left,
            width: dropdownPos.width,
            zIndex: 99999
          }}
        >
          <div className="premium-select-options">
            {options.map((option) => (
              <div 
                key={option.value}
                className={cn("premium-select-option", option.value === value && "selected")}
                onClick={() => handleSelect(option.value)}
              >
                <span>{option.label}</span>
                {option.value === value && <Check size={14} className="text-primary" />}
              </div>
            ))}
            {options.length === 0 && !footer && (
              <div className="premium-select-empty" style={{ padding: '20px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                No options found
              </div>
            )}
            {footer && (
              <div className="premium-select-footer" style={{ borderTop: '1px solid #f1f5f9', padding: '4px' }}>
                {footer}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}



