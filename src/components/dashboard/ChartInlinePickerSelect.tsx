import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { ChevronDown } from 'lucide-react';

export type ChartInlinePickerOption<T extends string = string> = {
  value: T;
  label: string;
  /** Optional native tooltip (e.g. SQL hints). */
  title?: string;
};

type ChartInlinePickerSelectProps<T extends string> = {
  /** Stable id for aria-labelledby from an external label. */
  id: string;
  options: ChartInlinePickerOption<T>[];
  value: T;
  onChange: (next: T) => void;
  disabled?: boolean;
  /** Shown on the listbox for screen readers. */
  listboxLabel: string;
  /** Renders the small reference graphic (right side of trigger and each row). */
  renderThumb: (option: ChartInlinePickerOption<T>) => ReactNode;
};

export function ChartInlinePickerSelect<T extends string>({
  id,
  options,
  value,
  onChange,
  disabled,
  renderThumb,
  listboxLabel,
}: ChartInlinePickerSelectProps<T>) {
  const listboxId = useId();
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const menuRef = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState({ top: 0, left: 0, width: 0 });

  const selected = options.find((o) => o.value === value);

  const updatePos = useCallback(() => {
    const el = wrapRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    setPos({
      top: rect.bottom + window.scrollY + 4,
      left: rect.left + window.scrollX,
      width: rect.width,
    });
  }, []);

  useEffect(() => {
    if (!open) return;
    updatePos();
    const onDoc = (e: MouseEvent) => {
      const t = e.target as Node;
      if (wrapRef.current?.contains(t)) return;
      if (menuRef.current?.contains(t)) return;
      setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    document.addEventListener('mousedown', onDoc);
    document.addEventListener('keydown', onKey);
    window.addEventListener('scroll', updatePos, true);
    window.addEventListener('resize', updatePos);
    return () => {
      document.removeEventListener('mousedown', onDoc);
      document.removeEventListener('keydown', onKey);
      window.removeEventListener('scroll', updatePos, true);
      window.removeEventListener('resize', updatePos);
    };
  }, [open, updatePos]);

  const pick = (v: T) => {
    onChange(v);
    setOpen(false);
  };

  return (
    <div ref={wrapRef} className="db-chat-chart-picker-wrap">
      <button
        id={id}
        type="button"
        className="db-chat-chart-picker-trigger"
        disabled={disabled}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listboxId}
        onClick={() => {
          if (disabled) return;
          setOpen((o) => !o);
        }}
      >
        <span className="db-chat-chart-picker-trigger-text" title={selected?.title}>
          {selected?.label ?? '—'}
        </span>
        <span className="db-chat-chart-picker-trigger-thumb">
          {selected ? renderThumb(selected) : null}
        </span>
        <ChevronDown
          size={16}
          className={open ? 'db-chat-chart-picker-chevron open' : 'db-chat-chart-picker-chevron'}
        />
      </button>
      {open &&
        createPortal(
          <div
            ref={menuRef}
            id={listboxId}
            role="listbox"
            aria-label={listboxLabel}
            className="db-chat-chart-picker-menu"
            style={{
              position: 'absolute',
              top: pos.top,
              left: pos.left,
              width: pos.width,
              zIndex: 100000,
            }}
          >
            {options.map((o) => (
              <button
                key={`${String(o.value)}-${o.label}`}
                type="button"
                role="option"
                aria-selected={o.value === value}
                title={o.title}
                className={
                  o.value === value ? 'db-chat-chart-picker-option selected' : 'db-chat-chart-picker-option'
                }
                onClick={() => pick(o.value)}
              >
                <span className="db-chat-chart-picker-option-label">{o.label}</span>
                <span className="db-chat-chart-picker-option-thumb">{renderThumb(o)}</span>
              </button>
            ))}
          </div>,
          document.body,
        )}
    </div>
  );
}
