import { useEffect, useState } from 'react';
import { Clock3, Play, Plus, Square } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { labService, type LabStatus, type LabStatusResponse } from '@/services/lab.service';
import { InstanceUrl } from './InstanceUrl';

const SESSION_MINUTES = {
  Beginner: 20,
  Easy: 30,
  Medium: 45,
  Hard: 60,
  Expert: 60,
} as const;

type DifficultyKey = keyof typeof SESSION_MINUTES;
const UUID = '[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}';
const uuidPattern = new RegExp(`^${UUID}$`, 'i');
const archivePathPattern = new RegExp(`^/labs/(?:crypto|web)/(${UUID})/${UUID}$`, 'i');
const headerPathPattern = new RegExp(`^/api/v1/labs/header-inspection/(${UUID})/${UUID}$`, 'i');
const reviewPathPattern = new RegExp(`^/api/v1/labs/template-review/(${UUID})/${UUID}$`, 'i');

function normalizeDifficulty(value?: string): DifficultyKey {
  const formatted = value ? value.charAt(0).toUpperCase() + value.slice(1).toLowerCase() : '';
  return formatted in SESSION_MINUTES ? (formatted as DifficultyKey) : 'Medium';
}

const statusLabels: Record<LabStatus, string> = {
  NOT_STARTED: 'Offline',
  STARTING: 'Starting',
  RUNNING: 'Running',
  STOPPING: 'Stopping',
  STOPPED: 'Stopped',
  RESETTING: 'Resetting',
  EXPIRED: 'Expired',
  FAILED: 'Failed',
};

function formatTime(seconds: number) {
  const days = Math.floor(seconds / 86_400);
  const hours = Math.floor(seconds / 3_600) % 24;
  const minutes = Math.floor(seconds / 60) % 60;
  if (days > 0) return `${days}d ${hours}h ${minutes}m`;
  return [...(hours ? [hours] : []), minutes, seconds % 60]
    .map((part) => String(part).padStart(2, '0'))
    .join(':');
}

export function ChallengeLabStatus({ challengeId, difficulty }: { challengeId: string; difficulty?: string }) {
  const [lab, setLab] = useState<LabStatusResponse | null>(null);
  const [remaining, setRemaining] = useState(0);
  const [error, setError] = useState(false);
  const [starting, setStarting] = useState(false);
  const [extending, setExtending] = useState(false);
  const [stopping, setStopping] = useState(false);
  const [actionError, setActionError] = useState('');
  const [extendNotice, setExtendNotice] = useState('');
  const difficultyLabel = normalizeDifficulty(difficulty);

  useEffect(() => {
    const controller = new AbortController();
    labService.getStatus(challengeId, controller.signal)
      .then((result) => {
        if (controller.signal.aborted) return;
        setLab(result);
        setRemaining(result.secondsRemaining);
      })
      .catch(() => {
        if (!controller.signal.aborted) setError(true);
      });
    return () => controller.abort();
  }, [challengeId]);

  useEffect(() => {
    if (lab?.status !== 'RUNNING') return;
    const deadline = performance.now() + lab.secondsRemaining * 1000;
    const interval = window.setInterval(() => {
      const seconds = Math.max(0, Math.ceil((deadline - performance.now()) / 1000));
      setRemaining(seconds);
      if (seconds === 0) window.clearInterval(interval);
    }, 250);
    return () => window.clearInterval(interval);
  }, [lab]);

  const status = lab?.status === 'RUNNING' && remaining === 0 ? 'EXPIRED' : lab?.status;
  const targetPath = lab?.targetUrl;
  const instanceId = lab?.instanceId;
  const archiveInstanceId = targetPath?.match(archivePathPattern)?.[1];
  const instanceUrl = status === 'RUNNING' && targetPath && instanceId && uuidPattern.test(instanceId) &&
    (targetPath === `/api/v1/targets/${instanceId}` || archiveInstanceId === instanceId ||
      (lab.challengeSlug === 'jinja2-ssti-secret-leak' && targetPath.match(reviewPathPattern)?.[1] === instanceId) ||
      (lab.challengeSlug === 'http2-header-semantics-lab' && targetPath.match(headerPathPattern)?.[1] === instanceId) ||
      targetPath === `/api/v1/labs/${encodeURIComponent(lab.challengeSlug || '')}/open/${instanceId}`)
      ? window.location.origin + targetPath
      : null;

  const busy = starting || extending || stopping;
  const label = starting
    ? 'Starting'
    : stopping
      ? 'Stopping'
      : lab?.unavailableReason
        ? 'Unavailable'
        : status
          ? statusLabels[status]
          : error
            ? 'Unavailable'
            : 'Checking';

  async function startTarget() {
    if (status === 'RUNNING' || busy) return;
    setStarting(true);
    setActionError('');
    setExtendNotice('');
    try {
      const result = await labService.startLab(challengeId);
      setLab(result);
      setRemaining(result.secondsRemaining ?? 0);
      setError(false);
    } catch {
      setActionError('Could not start the instance. Try again.');
    } finally {
      setStarting(false);
    }
  }

  async function extendTarget() {
    if (status !== 'RUNNING' || busy) return;
    setExtending(true);
    setActionError('');
    setExtendNotice('');
    try {
      const result = await labService.extendLab(challengeId);
      setLab(result);
      setRemaining(result.secondsRemaining ?? 0);
      setExtendNotice('Extended +15 min');
      window.setTimeout(() => {
        setExtendNotice((curr) => (curr === 'Extended +15 min' ? '' : curr));
      }, 2500);
    } catch {
      setActionError('Could not extend session time. Try again.');
    } finally {
      setExtending(false);
    }
  }

  async function stopTarget() {
    if (status !== 'RUNNING' || busy) return;
    setStopping(true);
    setActionError('');
    setExtendNotice('');
    try {
      const result = await labService.stopLab(challengeId);
      if (!result.success || result.status === 'RUNNING') {
        setActionError('The instance is still running. Try again.');
        return;
      }
      setLab((current) => current && { ...current, status: result.status, targetUrl: null, secondsRemaining: 0 });
      setRemaining(0);
    } catch {
      setActionError('Could not stop the instance. Try again.');
    } finally {
      setStopping(false);
    }
  }

  return (
    <section aria-label="Challenge instance" className="space-y-3 rounded-xl border border-cyber-border bg-cyber-card p-4 shadow-sm">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-cyber-border/60 pb-2.5">
        <h3 className="text-base font-bold text-cyber-text">Challenge instance</h3>
        <span
          role="status"
          className={`inline-flex items-center gap-1.5 rounded border px-2 py-0.5 font-mono text-[10px] font-semibold ${
            status === 'RUNNING' && !stopping
              ? 'border-success-border bg-success-pale text-success-ink'
              : 'border-cyber-border bg-cyber-bg text-cyber-muted'
          }`}
        >
          <span
            className={`h-1.5 w-1.5 rounded-full ${
              status === 'RUNNING' && !stopping ? 'bg-success-ink' : 'bg-cyber-muted'
            }`}
            aria-hidden="true"
          />
          {label}
        </span>
      </div>

      {status === 'RUNNING' && !lab?.unavailableReason ? (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-cyber-border/75 bg-cyber-bg px-3 py-2">
            <div>
              <p className="flex items-center gap-1.5 text-[11px] font-medium text-cyber-muted">
                <Clock3 className="h-3.5 w-3.5" aria-hidden="true" /> Time remaining
              </p>
              <p className="font-mono text-2xl font-semibold leading-tight tabular-nums text-cyber-text" role="timer">
                {formatTime(remaining)}
              </p>
            </div>
            {extendNotice ? (
              <span role="status" className="rounded border border-success-border bg-success-pale px-2 py-1 font-mono text-[11px] font-semibold text-success-ink">
                {extendNotice}
              </span>
            ) : (
              <span className="rounded border border-cyber-border bg-cyber-card px-2 py-1 text-xs font-medium text-cyber-muted">
                {difficultyLabel}
              </span>
            )}
          </div>

          {instanceUrl && <InstanceUrl key={instanceUrl} url={instanceUrl} disabled={busy} />}

          <div className="flex flex-wrap items-center gap-2">
            <Button
              size="sm"
              variant="outline"
              onClick={extendTarget}
              disabled={busy}
              className="border-cyber-border bg-cyber-card text-cyber-text hover:bg-cyber-elevated"
            >
              <Plus className="mr-1 h-3.5 w-3.5" aria-hidden="true" />
              {extending ? 'Extending...' : 'Extend +15 min'}
            </Button>
            <Button
              size="sm"
              variant="outline"
              onClick={stopTarget}
              disabled={busy}
              className="border-rose-500/30 bg-cyber-card text-cyber-danger hover:bg-rose-50 hover:text-cyber-danger"
            >
              <Square className="mr-1.5 h-3 w-3" aria-hidden="true" />
              {stopping ? 'Stopping...' : 'Stop instance'}
            </Button>
          </div>
        </div>
      ) : (
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-cyber-muted">
            {lab?.unavailableReason || `${difficultyLabel} · ${SESSION_MINUTES[difficultyLabel]} minutes`}
          </p>
          {status !== 'STARTING' && status !== 'STOPPING' && status !== 'RESETTING' && (
            <Button
              size="sm"
              variant="outline"
              onClick={startTarget}
              disabled={busy || Boolean(lab?.unavailableReason) || (!lab && !error)}
              className="border-cyber-border bg-cyber-card text-cyber-text hover:bg-cyber-elevated"
            >
              <Play className="mr-1.5 h-3.5 w-3.5" aria-hidden="true" />
              {starting ? 'Starting...' : 'Start Instance'}
            </Button>
          )}
        </div>
      )}

      {error && !actionError && (
        <p role="alert" className="text-xs text-cyber-danger">Could not load lab status.</p>
      )}
      {actionError && <p role="alert" className="text-xs text-cyber-danger">{actionError}</p>}
    </section>
  );
}
