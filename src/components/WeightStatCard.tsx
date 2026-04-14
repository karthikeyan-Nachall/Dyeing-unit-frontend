import React from 'react';
import { LucideIcon, ArrowUpRight, ArrowDownRight } from 'lucide-react';
import { cn } from '@/lib/utils';

interface Variance {
  value: number;
  label: string;
}

interface WeightStatCardProps {
  title: string;
  subtitle?: string;
  value: string | number;
  icon: LucideIcon;
  color: string;
  loading?: boolean;
  variance?: Variance | null;
  className?: string;
}

export function WeightStatCard({
  title,
  subtitle,
  value,
  icon: Icon,
  color,
  loading = false,
  variance,
  className
}: WeightStatCardProps) {
  if (loading) {
    return (
      <div className={cn("bg-white rounded-xl p-8 shadow-sm border border-gray-100 animate-pulse", className)}>
        <div className="flex items-start justify-between mb-4">
          <div className="h-4 w-24 bg-gray-200 rounded" />
          <div className="h-10 w-10 bg-gray-200 rounded-lg" />
        </div>
        <div className="h-8 w-32 bg-gray-200 rounded mb-2" />
        <div className="h-3 w-48 bg-gray-200 rounded" />
      </div>
    );
  }

  const isPositive = variance ? variance.value >= 0 : false;
  const absValue = variance ? Math.abs(variance.value).toFixed(1) : '0.0';

  const colorClass = color.replace('bg-', '');

  return (
    <div className={cn("weight-stat-card", className)}>
      {/* Icon Box in Top Left */}
      <div className="card-header-icon">
        <div className={cn("card-icon-box", colorClass)}>
          <Icon size={24} />
        </div>
      </div>

      <div className="card-details">
        <h3 className="card-title">{title}</h3>
        <div className="stat-value">{value}</div>
        
        {subtitle && (
          <p className="card-subtitle">
            {subtitle}
          </p>
        )}
        
        {variance && (
          <div className="variance-row">
            <div className={cn(
              "variance-badge",
              isPositive ? "positive" : "negative"
            )}>
              {isPositive ? <ArrowUpRight size={12} /> : <ArrowDownRight size={12} />}
              {absValue}%
            </div>
            <span className="variance-label">{variance.label}</span>
          </div>
        )}
      </div>
    </div>
  );
}
