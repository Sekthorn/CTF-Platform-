import { Search } from 'lucide-react';
import { useLayoutEffect, useRef } from 'react';
import type { ComponentPropsWithoutRef, PropsWithChildren, ReactNode } from 'react';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';

interface CatalogFiltersProps {
  label: string;
  gridClassName: string;
  summary: ReactNode;
  onClear?: () => void;
}

const fieldClass = 'block min-w-0 text-xs font-semibold text-cyber-text';
const fieldInteractionClass = 'hover:border-cyber-primary/60 focus:border-cyber-primary focus:outline-none focus:ring-2 focus:ring-cyber-primary/20 motion-safe:transition-[border-color,box-shadow] motion-safe:duration-150';
export const catalogPressClass = 'motion-safe:transition-[background-color,color,border-color,transform] motion-safe:duration-150 motion-safe:active:scale-[.97] motion-reduce:transition-none';

export function useCatalogTransition(resultKey: string) {
  const resultsRef = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const results = resultsRef.current;
    if (!results?.animate || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const animation = results.animate(
      [
        { opacity: 0.65, transform: 'translateY(5px)' },
        { opacity: 1, transform: 'translateY(0)' },
      ],
      { duration: 180, easing: 'ease-out' }
    );
    return () => animation.cancel();
  }, [resultKey]);

  return resultsRef;
}

export function CatalogFilters({ label, gridClassName, summary, onClear, children }: PropsWithChildren<CatalogFiltersProps>) {
  return (
    <section aria-label={label} className="space-y-3 rounded-[14px] border border-cyber-border/75 bg-cyber-card p-3 shadow-sm sm:p-4">
      <div className={cn('grid grid-cols-2 gap-3', gridClassName)}>{children}</div>
      <div className="flex min-h-8 flex-wrap items-center justify-between gap-x-3 border-t border-cyber-border/60 pt-2">
        <p role="status" className="text-xs text-cyber-muted">{summary}</p>
        {onClear && (
          <button type="button" onClick={onClear} className={cn('rounded-md px-2 py-1.5 text-xs font-semibold text-cyber-primary hover:bg-cyber-elevated', catalogPressClass)}>
            Clear filters
          </button>
        )}
      </div>
    </section>
  );
}

export function CatalogSearch({ className, ...props }: ComponentPropsWithoutRef<typeof Input>) {
  return (
    <label className={cn(fieldClass, className)}>
      Search
      <span className="relative mt-1.5 block">
        <Search className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-cyber-muted" aria-hidden="true" />
        <Input
          {...props}
          type="search"
          className={cn('h-10 w-full border-cyber-border/80 bg-cyber-bg pl-9 text-xs text-cyber-text shadow-none placeholder:text-cyber-muted motion-reduce:transition-none', fieldInteractionClass)}
        />
      </span>
    </label>
  );
}

export function CatalogSelect({ label, className, children, ...props }: ComponentPropsWithoutRef<'select'> & { label: string }) {
  return (
    <label className={cn(fieldClass, className)}>
      {label}
      <select {...props} className={cn('mt-1.5 h-10 w-full min-w-0 cursor-pointer rounded-lg border border-cyber-border/80 bg-cyber-bg px-2.5 text-xs text-cyber-text', fieldInteractionClass)}>
        {children}
      </select>
    </label>
  );
}
