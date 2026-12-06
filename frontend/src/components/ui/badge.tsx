import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center rounded px-2 py-0.5 text-xs font-medium transition-colors focus:outline-none focus:ring-1 focus:ring-ring',
  {
    variants: {
      variant: {
        default:
          'border border-cyber-border bg-cyber-elevated text-cyber-primary hover:bg-cyber-bg',
        secondary:
          'border border-cyber-border bg-cyber-bg text-cyber-muted hover:bg-cyber-elevated',
        destructive:
          'border border-rose-500/30 bg-rose-950 text-cyber-danger hover:bg-rose-900',
        outline:
          'border border-cyber-border bg-cyber-card text-cyber-text',
        easy:
          'border border-success-border bg-success-pale text-success-ink font-mono',
        medium:
          'border border-amber-700/30 bg-amber-950 text-cyber-warning font-mono',
        hard:
          'border border-rose-500/30 bg-rose-950 text-cyber-danger font-mono',
        insane:
          'border border-purple-700/30 bg-purple-950 text-purple-700 font-mono font-bold',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof badgeVariants> {}

function Badge({ className, variant, ...props }: BadgeProps) {
  return <div className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
