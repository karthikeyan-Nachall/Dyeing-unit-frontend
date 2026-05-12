import type { ReactNode } from 'react';

type Props = {
  label: string;
  value: string;
  icon?: ReactNode;
};

/** Muted read-only field aligned with `.form-group` / `.form-input` styling. */
export default function ReadonlyFormValue({ label, value, icon }: Props) {
  return (
    <div className="form-group" style={{ marginBottom: 0 }}>
      <label
        className="form-label"
        style={{
          color: '#94a3b8',
          fontSize: 11,
          fontWeight: 800,
          textTransform: 'uppercase',
          marginBottom: 8,
          display: 'flex',
          alignItems: 'center',
          gap: 4,
        }}
      >
        {icon}
        {label}
      </label>
      <input
        readOnly
        title={value}
        className="form-input"
        value={value}
        style={{
          background: '#f1f5f9',
          borderColor: '#e2e8f0',
          color: '#334155',
          cursor: 'default',
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
        }}
      />
    </div>
  );
}
