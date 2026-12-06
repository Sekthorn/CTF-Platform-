import { createHash, timingSafeEqual } from 'node:crypto';
import { advancedPuzzles } from './crypto-advanced-puzzles';
import { classicalPuzzles } from './crypto-classical-puzzles';
import { modernPuzzles } from './crypto-modern-puzzles';
import { competitionPuzzles } from './crypto-competition-puzzles';
import { canonicalCryptographySlug } from './crypto-challenge-slugs';

const puzzles = { ...classicalPuzzles, ...modernPuzzles, ...advancedPuzzles, ...competitionPuzzles };

export function getCryptographyPuzzle(slug: string) {
  const canonicalSlug = canonicalCryptographySlug(slug);
  return Object.hasOwn(puzzles, canonicalSlug) ? puzzles[canonicalSlug] : null;
}

export function matchesCryptographyAnswer(slug: string, expected: string, input: string) {
  let submitted = input.trim().toLowerCase();
  if (slug === 'keyed-receipt' || slug === 'branch-to-root') {
    submitted = submitted.split(',').map((value) => value.trim()).join(',');
  }
  if (slug === 'the-evidence-ledger') {
    try {
      const value = JSON.parse(submitted);
      submitted = JSON.stringify({ root: value.root, consistency: value.consistency, inclusion: value.inclusion });
    } catch {
      return false;
    }
  }

  const digest = (value: string) => createHash('sha256').update(value).digest();
  return timingSafeEqual(digest(expected), digest(submitted));
}
