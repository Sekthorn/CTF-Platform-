import * as React from 'react';
import { cva, type VariantProps } from 'class-variance-authority';
import { cn } from '@/lib/utils';
import { Loader2 } from 'lucide-react';

const buttonVariants = cva(
  'inline-flex items-center justify-center whitespace-nowrap rounded-md text-sm font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:pointer-events-none disabled:opacity-50 select-none',
  {
    variants: {
      variant: {
        default:
          'border border-cyber-border bg-cyber-card text-cyber-text hover:bg-cyber-elevated hover:text-cyber-primary font-semibold',
        primary:
          'border border-cyber-primary bg-cyber-primary text-white shadow-sm hover:bg-emerald-600 active:bg-emerald-700 font-semibold',
        secondary:
          'border border-cyber-border bg-cyber-elevated text-cyber-text hover:bg-cyber-bg font-medium',
        destructive:
          'border border-rose-500/30 bg-cyber-card text-cyber-danger hover:bg-rose-50 hover:text-cyber-danger font-medium',
        outline:
          'border border-cyber-border bg-cyber-card text-cyber-text hover:bg-cyber-elevated hover:text-cyber-primary',
        ghost:
          'text-cyber-muted hover:bg-cyber-elevated hover:text-cyber-text',
        link:
          'text-cyber-primary underline-offset-4 hover:underline p-0',
      },
      size: {
        default: 'h-9 px-4 py-2',
        sm: 'h-8 rounded-md px-3 text-xs',
        lg: 'h-10 rounded-md px-6',
        icon: 'h-9 w-9',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  isLoading?: boolean;
}

const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, isLoading, children, disabled, ...props }, ref) => {
    return (
      <button
        className={cn(buttonVariants({ variant, size, className }))}
        ref={ref}
        disabled={disabled || isLoading}
        {...props}
      >
        {isLoading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
        {children}
      </button>
    );
  }
);
Button.displayName = 'Button';

export { Button, buttonVariants };
