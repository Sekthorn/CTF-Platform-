import { BadRequestException, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
import { LabStatus } from '@prisma/client';

export const HEADER_LAB = 'http2-header-semantics-lab';
export const HEADER_INSPECTION_PATH = '/api/v1/labs/header-inspection';

export function usesBuiltinHeaderLab(slug: string) {
  return process.env.NODE_ENV === 'production' && slug === HEADER_LAB &&
    !process.env.LAB_PUBLIC_ORIGIN && !process.env.LAB_CONTROL_KEY && !process.env.LAB_CONTROL_ORIGIN;
}
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;
const tokenPattern = /^[a-f0-9]{64}$/;
type Challenge = { id: string; slug: string };
type Action = 'start' | 'status' | 'stop' | 'extend' | 'verify';

function settings(slug: string) {
  const origin = process.env.LAB_PUBLIC_ORIGIN;
  const key = process.env.LAB_CONTROL_KEY;
  if (slug !== HEADER_LAB || !origin || !key || key.length < 32) return null;
  const controlOrigin = process.env.LAB_CONTROL_ORIGIN || 'http://172.28.42.1:18443';
  try {
    const url = new URL(origin);
    const control = new URL(controlOrigin);
    if (control.origin !== controlOrigin || control.protocol !== 'http:' ||
        !['172.28.42.1', '127.0.0.1'].includes(control.hostname)) return null;
    if (origin !== url.origin || url.protocol !== 'https:' ||
        url.hostname === new URL(process.env.CORS_ORIGIN || '').hostname) return null;
  } catch { return null; }
  return { origin, key, controlOrigin };
}

export function hostedLabEnabled(slug: string) {
  return settings(slug) !== null;
}

async function request(player: string, challenge: string, action: Action, flag?: string) {
  const config = settings(challenge);
  if (!config) throw new ServiceUnavailableException('Hosted lab is not configured.');
  let response: Response;
  try {
    // The SSH forward on the platform bridge reaches only the worker's control listener.
    response = await fetch(config.controlOrigin + '/sessions', {
      method: 'POST', redirect: 'error', signal: AbortSignal.timeout(4000),
      headers: { Authorization: 'Bearer ' + config.key, 'Content-Type': 'application/json' },
      body: JSON.stringify({ player, challenge, action, flag }),
    });
    if (response.ok) return await response.json();
  } catch { throw new ServiceUnavailableException('Hosted lab worker is unreachable.'); }
  if (response.status === 409) throw new BadRequestException('The instance is no longer active.');
  throw new ServiceUnavailableException('Hosted lab worker is unavailable.');
}

async function readSession(userId: string, challenge: Challenge, action: Exclude<Action, 'verify'>) {
  const row = await request(userId, challenge.slug, action);
  if (!row || !['NOT_STARTED', 'RUNNING', 'EXPIRED', 'STOPPED'].includes(row.status) ||
      (row.status !== 'NOT_STARTED' && (!uuid.test(row.instanceId) ||
        !Number.isSafeInteger(row.startedAt) || !Number.isSafeInteger(row.expiresAt))) ||
      (row.status === 'RUNNING' && !tokenPattern.test(row.token))) {
    throw new ServiceUnavailableException('Invalid hosted lab response.');
  }
  return row as { status: LabStatus; instanceId: string | null; token: string | null;
    startedAt: number | null; expiresAt: number | null };
}

export async function hostedSession(userId: string, challenge: Challenge, action: 'start' | 'extend'): Promise<{
  challengeId: string; challengeSlug: string; instanceId: string; targetUrl: string;
  status: LabStatus; startedAt: Date | null; expiresAt: Date | null; secondsRemaining: number;
}>;
export async function hostedSession(userId: string, challenge: Challenge, action: 'status' | 'stop'): Promise<{
  challengeId: string; challengeSlug: string; instanceId: string | null; targetUrl: string | null;
  status: LabStatus; startedAt: Date | null; expiresAt: Date | null; secondsRemaining: number;
}>;
export async function hostedSession(userId: string, challenge: Challenge, action: Exclude<Action, 'verify'>) {
  const row = await readSession(userId, challenge, action);
  const running = row.status === 'RUNNING';
  if (!running && (action === 'start' || action === 'extend')) throw new ServiceUnavailableException('Instance is inactive.');
  return {
    challengeId: challenge.id, challengeSlug: challenge.slug, instanceId: row.instanceId, status: row.status,
    targetUrl: running ? `/api/v1/labs/${challenge.slug}/open/${row.instanceId}` : null,
    startedAt: row.startedAt === null ? null : new Date(row.startedAt),
    expiresAt: row.expiresAt === null ? null : new Date(row.expiresAt),
    secondsRemaining: running ? Math.max(0, Math.ceil((row.expiresAt! - Date.now()) / 1000)) : 0,
  };
}

export async function hostedDestination(userId: string, challenge: Challenge, instanceId: string) {
  const row = await readSession(userId, challenge, 'status');
  if (row.status !== 'RUNNING' || row.instanceId !== instanceId) throw new NotFoundException('Instance is inactive.');
  return settings(challenge.slug)!.origin + '/#' + row.token;
}

export async function verifyHostedFlag(userId: string, slug: string, flag: string) {
  return (await request(userId, slug, 'verify', flag))?.correct === true;
}
