import {
  createCipheriv, createHash, createHmac, createPrivateKey, createPublicKey,
  hkdfSync, sign, type KeyObject,
} from 'node:crypto';

export interface PuzzleInput {
  flag: string;
  run: string;
  secret: string;
  rsaKeys?: string[];
  rsaWrapped?: string;
}

export interface PuzzlePackage {
  files: Record<string, string | Buffer>;
  answer?: string;
}

export interface PuzzleDefinition {
  archiveNote: string;
  suggestedTools: readonly [string, ...string[]];
  solution: string;
  build(input: PuzzleInput): PuzzlePackage;
  checkpoint?: string;
  needsRsaKeys?: boolean;
}

export const jsonFile = (value: unknown) => JSON.stringify(value, null, 2) + '\n';
export const hex = (value: Uint8Array) => Buffer.from(value).toString('hex').toUpperCase();
export const sha = (value: string | Buffer) => createHash('sha256').update(value).digest('hex');
export const mac = (key: Buffer, data: string | Buffer) => createHmac('sha256', key).update(data).digest('hex');
export const b64 = (value: string | Buffer) => Buffer.from(value).toString('base64');

export function puzzleBytes(input: PuzzleInput, label: string, length: number) {
  return Buffer.from(hkdfSync('sha256', input.secret, input.run, `websec:crypto:v1:${label}`, length));
}

export function shuffle<T>(items: T[], entropy: Buffer): T[] {
  const result = items.slice();
  for (let i = result.length - 1; i > 0; i--) {
    const j = entropy.readUInt32LE((i - 1) * 4) % (i + 1);
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}

export function seal(key: Buffer, nonce: Buffer, aad: string, plaintext: string | Buffer) {
  const cipher = createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(Buffer.from(aad));
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(plaintext)), cipher.final()]);
  return { nonce: hex(nonce), aad, tag: hex(cipher.getAuthTag()), ciphertext: b64(ciphertext) };
}

export function signer(input: PuzzleInput, label: string) {
  // PKCS#8 encoding of an Ed25519 seed, using the ed25519 OID and nested octet strings.
  const seed = puzzleBytes(input, `ed25519:${label}`, 32);
  const der = Buffer.concat([Buffer.from('302e020100300506032b657004220420', 'hex'), seed]);
  return createPrivateKey({ key: der, format: 'der', type: 'pkcs8' });
}

export const publicPem = (key: KeyObject) => createPublicKey(key).export({ type: 'spki', format: 'pem' }).toString();
export function signedRecord(key: KeyObject, value: unknown) {
  const body = Buffer.from(JSON.stringify(value));
  return { body: b64(body), signature: b64(sign(null, body, key)) };
}

export function shares(input: PuzzleInput, target: Buffer, threshold: 2 | 3, count: number, label: string) {
  const field = 257;
  // Reduce pseudorandom words using rejection sampling so coefficients are uniform in the field.
  const entropy = puzzleBytes(input, `shares:${label}`, target.length * threshold * 4);
  let offset = 0;
  const polynomial = Array.from(target, (value) => {
    const coefficients = [value];
    while (coefficients.length < threshold) {
      const word = entropy.readUInt16LE(offset);
      offset += 2;
      if (word !== 65535) coefficients.push(word % field);
    }
    return coefficients;
  });
  return Array.from({ length: count }, (_, i) => ({
    x: i + 1,
    values: polynomial.map((terms) =>
      terms.reduceRight((sum, term) => (sum * (i + 1) + term) % field, 0),
    ),
  }));
}

function splitIndex(size: number) {
  return 2 ** Math.floor(Math.log2(size - 1));
}

export function merkleRoot(leaves: Buffer[]): Buffer {
  if (leaves.length <= 1) {
    const input = leaves.length ? Buffer.concat([Buffer.of(0), leaves[0]]) : Buffer.alloc(0);
    return createHash('sha256').update(input).digest();
  }
  const split = splitIndex(leaves.length);
  return createHash('sha256').update(Buffer.of(1))
    .update(merkleRoot(leaves.slice(0, split))).update(merkleRoot(leaves.slice(split))).digest();
}

export function inclusionPath(leaves: Buffer[], index: number): string[] {
  if (leaves.length === 1) return [];
  const split = splitIndex(leaves.length);
  const left = leaves.slice(0, split);
  const right = leaves.slice(split);
  return index < split
    ? [...inclusionPath(left, index), merkleRoot(right).toString('hex')]
    : [...inclusionPath(right, index - split), merkleRoot(left).toString('hex')];
}

export function consistencyPath(leaves: Buffer[], oldSize: number, complete = true): string[] {
  if (oldSize === leaves.length) return complete ? [] : [merkleRoot(leaves).toString('hex')];
  const split = splitIndex(leaves.length);
  const left = leaves.slice(0, split);
  const right = leaves.slice(split);
  return oldSize <= split
    ? [...consistencyPath(left, oldSize, complete), merkleRoot(right).toString('hex')]
    : [...consistencyPath(right, oldSize - split, false), merkleRoot(left).toString('hex')];
}
