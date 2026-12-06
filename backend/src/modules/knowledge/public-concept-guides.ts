const publicCryptographyGuideSlugs = new Set([
  'crypto-encodings-and-classical-ciphers',
  'crypto-hashes-and-hmac',
  'crypto-authenticated-encryption-and-key-derivation',
  'crypto-digital-signatures-and-key-verification',
  'crypto-secret-sharing-and-recovery',
  'crypto-merkle-trees-and-proofs',
  'crypto-base64-text-transport',
  'crypto-alphabet-rotations',
  'crypto-xor-and-two-part-sharing',
  'crypto-repeating-key-ciphers',
  'crypto-transposition-and-order',
  'crypto-coordinate-grids',
  'crypto-authenticating-messages-with-hmac',
  'crypto-bytes-and-modular-congruences',
  'crypto-purpose-specific-keys-with-hkdf',
  'crypto-hybrid-encryption-and-key-wrapping',
  'crypto-dual-control-and-key-recovery',
  'crypto-signing-key-rotation-and-delegation',
  'crypto-authenticating-chunked-backups',
  'crypto-append-only-logs-and-transparency',
  'crypto-authenticated-hash-chains',
  'crypto-independent-release-approvals',
  'crypto-batch-membership-evidence',
  'crypto-parity-recovery-and-integrity',
  'crypto-transcript-context-binding',
  'crypto-residues-and-fixed-width-encoding',
  'crypto-witness-quorums-and-checkpoints',
]);

export function isPublicConceptGuide(lesson: { category?: string; slug?: string }): boolean {
  return lesson.category === 'cryptography' &&
    typeof lesson.slug === 'string' &&
    publicCryptographyGuideSlugs.has(lesson.slug);
}
