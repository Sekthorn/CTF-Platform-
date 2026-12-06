import { useState } from 'react';
import { Copy } from 'lucide-react';
import { Button } from '@/components/ui/button';

export function InstanceUrl({ url, label = 'Instance URL', disabled = false }: {
  url: string;
  label?: string;
  disabled?: boolean;
}) {
  const [feedback, setFeedback] = useState('');

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(url);
      setFeedback('URL copied.');
    } catch {
      setFeedback('Select and copy the URL above.');
    }
  }

  return (
    <div className="rounded-lg border border-cyber-border/80 bg-cyber-bg px-3 py-2">
      <div className="mb-1 flex items-center justify-between gap-2">
        <span className="text-xs font-semibold text-cyber-text">{label}</span>
        <Button
          size="sm"
          variant="ghost"
          className="h-7 gap-1.5 px-2"
          onClick={copyUrl}
          disabled={disabled}
          aria-label={`Copy ${label.toLowerCase()}`}
        >
          <Copy className="h-3.5 w-3.5" aria-hidden="true" /> Copy
        </Button>
      </div>
      <a
        className="block break-all font-mono text-xs leading-relaxed text-emerald-400 underline underline-offset-2"
        href={url}
        target="_blank"
        rel="noopener noreferrer"
      >
        {url}
      </a>
      {feedback && <p role="status" className="mt-1 text-xs text-cyber-muted">{feedback}</p>}
    </div>
  );
}
