import { getCryptographyPuzzle } from './cryptography-puzzles';
import { HEADER_INSPECTION_PATH, hostedLabEnabled, usesBuiltinHeaderLab } from './hosted-header-lab';

export const TEMPLATE_REVIEW_SLUG = 'jinja2-ssti-secret-leak';
export const TEMPLATE_REVIEW_PATH = '/api/v1/labs/template-review';

export function labTarget(slug: string, status: string) {
  if (status !== 'PUBLISHED') return 'preview';
  if (getCryptographyPuzzle(slug)) return 'crypto';
  if (process.env.NODE_ENV !== 'production') return 'local';
  if (slug === TEMPLATE_REVIEW_SLUG) return 'template-review';
  if (usesBuiltinHeaderLab(slug)) return 'header-inspection';
  if (hostedLabEnabled(slug)) return 'worker';
  return 'preview';
}

export type LabTarget = ReturnType<typeof labTarget>;

export function webSessionPath(target: LabTarget) {
  if (target === 'template-review') return TEMPLATE_REVIEW_PATH;
  if (target === 'header-inspection') return HEADER_INSPECTION_PATH;
  return null;
}

export const templateReviewDescription =
  'Review how an email notification turns a customer name into a rendered message. Identify the unsafe step and choose a repair.';
