import React from 'react';
import { LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils';

interface StatCardProps {
  label: string;
  value: string | number;
  subValue?: string;
  icon: LucideIcon;
  trend?: string;
  accentColor?: 'green' | 'cyan' | 'amber' | 'purple';
  className?: string;
}

export const StatCard: React.FC<StatCardProps> = ({
  label,
  value,
  subValue,
  icon: Icon,
  trend,
  accentColor = 'green',
  className,
}) => {
  const iconBg = {
    green: 'bg-success-pale border-success-border text-success-ink',
    cyan: 'bg-cyber-elevated border-cyber-border text-cyber-primary',
    amber: 'bg-amber-950 border-amber-700/30 text-cyber-warning',
    purple: 'bg-cyber-elevated border-cyber-border text-cyber-secondary',
  }[accentColor];

  return (
    <div
      className={cn(
        'h-full min-w-0 rounded-[13px] border border-cyber-border/75 bg-cyber-card p-3.5 shadow-sm sm:p-4',
        className
      )}
    >
      <div className="flex items-center gap-2.5">
        <div className={cn('flex h-8 w-8 shrink-0 items-center justify-center rounded-md border', iconBg)}>
          <Icon className="h-4 w-4" aria-hidden="true" />
        </div>
        <span className="text-xs font-semibold leading-tight text-cyber-muted">{label}</span>
      </div>
      <div className="mt-3 flex flex-wrap items-baseline gap-x-1.5">
        <span className="font-mono text-2xl font-bold tracking-tight text-cyber-text sm:text-3xl">
          {value}
        </span>
        {subValue && (
          <span className="text-xs text-cyber-muted">
            {subValue}
          </span>
        )}
      </div>
      {trend && (
        <p className="mt-1.5 text-[11px] leading-relaxed text-cyber-muted">
          {trend}
        </p>
      )}
    </div>
  );
};

export default StatCard;
