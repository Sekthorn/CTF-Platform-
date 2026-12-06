import { cn } from '@/lib/utils';

export function SuggestedTools({ tools, className }: { tools?: readonly string[]; className?: string }) {
  if (!tools?.length) return null;

  return (
    <section
      aria-label="Suggested Tools"
      className={cn('flex flex-wrap items-center gap-x-2 gap-y-1.5 font-mono text-[11px]', className)}
    >
      <span className="shrink-0 font-medium text-cyber-muted">Suggested Tools:</span>
      <ul role="list" className="flex min-w-0 flex-wrap gap-1.5">
        {tools.map((tool) => (
          <li key={tool} className="max-w-full break-words rounded border border-cyber-border bg-cyber-bg px-2 py-0.5 text-cyber-text">
            {tool}
          </li>
        ))}
      </ul>
    </section>
  );
}
