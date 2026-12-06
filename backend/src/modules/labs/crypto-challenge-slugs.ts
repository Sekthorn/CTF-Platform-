const legacySlugs = new Map([
  ['aica-roaster-receipts', 'roasters-receipts'],
  ['aica-gallery-release', 'gallery-release'],
  ['aica-blend-audit', 'blend-audit'],
]);

export function canonicalCryptographySlug(slug: string): string {
  return legacySlugs.get(slug) ?? slug;
}
