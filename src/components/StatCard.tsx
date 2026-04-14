import type { ReactNode } from 'react';

interface StatCardProps {
  label: string;
  value: string | number;
  icon?: ReactNode;
  valueClass?: string;
}

export default function StatCard({ label, value, icon, valueClass }: StatCardProps) {
  return (
    <div className="stat-card">
      <div>
        <div className="stat-card-label">{label}</div>
        <div className={`stat-card-value${valueClass ? ' ' + valueClass : ''}`}>{value}</div>
      </div>
      {icon && <div className="stat-card-icon">{icon}</div>}
    </div>
  );
}
