import { createPublicKey } from 'node:crypto';
import {
  b64, consistencyPath, hex, inclusionPath, jsonFile, merkleRoot, publicPem,
  puzzleBytes, seal, sha, shares, shuffle, signedRecord, signer, type PuzzleDefinition,
} from './crypto-puzzle-utils';

export const advancedPuzzles: Record<string, PuzzleDefinition> = {
  'dual-control-recovery': {
    suggestedTools: ['Node.js · crypto.verify() and createHash()', 'Node.js · modular arithmetic', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'Verify the inventory signature over its Base64-decoded body. Match the ticket to a revision in the inventory. Check each share body against its pinned SHA-256 digest. Reconstruct the AES-256-GCM key from any two authentic, distinct shares in that recovery set using interpolation modulo 257.',
    solution: 'Verify the pinned inventory signature and select the revision by archive and date. Validate share digests. Interpolate two different share columns at zero. Use the resulting 32-byte key to open the matching revision.',
    build(input) {
      const trusted = signer(input, 'recovery-trusted');
      const ticket = { archiveId: 'NORTH', date: '2026-09-18' };
      const authenticBySet = new Map<string, Map<string, string>>();
      const sets = [
        { ...ticket, id: 'R2', key: puzzleBytes(input, 'current-backup-key', 32), revision: 'current.json' },
        { archiveId: 'NORTH', date: '2026-09-12', id: 'R1', key: puzzleBytes(input, 'old-backup-key', 32), revision: 'older.json' },
      ];
      const records = sets.flatMap((set) => {
        const digests = new Map<string, string>();
        authenticBySet.set(set.id, digests);
        return shares(input, set.key, 2, 3, set.id).map((share) => {
          const id = `${set.id}-${share.x}`;
          const body = jsonFile({ recoverySet: set.id, ...share });
          digests.set(id, sha(body));
          return { id, body: b64(body) };
        });
      });
      const damaged = JSON.parse(Buffer.from(records[0].body, 'base64').toString());
      damaged.values[0] = (damaged.values[0] + 1) % 257;
      records[0] = { ...records[0], body: b64(jsonFile(damaged)) };
      const inventory = sets.map(({ id, archiveId, date, revision }) => ({
        recoverySet: id,
        archiveId,
        date,
        revision,
        shares: Object.fromEntries(authenticBySet.get(id)!),
      }));
      return { files: {
        'inventory-key.pem': publicPem(trusted),
        'ticket.json': jsonFile(ticket),
        'inventory.json': jsonFile(signedRecord(trusted, inventory)),
        'shares.json': jsonFile(shuffle(records, puzzleBytes(input, 'recovery-order', 20))),
        'current.json': jsonFile(seal(sets[0].key, puzzleBytes(input, 'recovery-nonce:R2', 12), 'NORTH:R2', input.flag)),
        'older.json': jsonFile(seal(sets[1].key, puzzleBytes(input, 'recovery-nonce:R1', 12), 'NORTH:R1', 'Prior revision')),
      } };
    },
  },
  'the-rotating-signer': {
    suggestedTools: ['Node.js · crypto.verify()', 'Node.js · Buffer and createHash()'],
    archiveNote: 'Verify the policy body using root.pem and candidate bodies using their delegated public keys. Signatures are Ed25519 over the Base64-decoded bodies. Authorization spans inclusive from/to epochs. A revocation takes effect at its listed epoch. Select one authorized manifest per group. Join the indicated zero-based byte ranges from evidence.bin in ascending group order, then submit the SHA-256 hex digest.',
    solution: 'Verify the root-signed policy. Apply namespace, inclusive epoch range, and effective revocation to each candidate signer. Verify the selected signatures and reconstruct the ordered evidence ranges. Hash the complete result.',
    checkpoint: 'SHA-256 digest of the reconstructed evidence, in hex',
    build(input) {
      const root = signer(input, 'rotation-root');
      const definitions = [
        { id: 'desk-41', namespace: 'relay', from: 10, to: 35 },
        { id: 'desk-15', namespace: 'relay', from: 15, to: 26 },
        { id: 'desk-27', namespace: 'relay', from: 10, to: 35 },
        { id: 'desk-64', namespace: 'terminal', from: 10, to: 35 },
      ];
      const keys = definitions.map(({ id }) => signer(input, `rotation:${id}`));
      const policy = {
        release: { namespace: 'relay', epoch: 27 },
        delegatedKeys: definitions.map((record, i) => ({ ...record, pem: publicPem(keys[i]) })),
        revoked: [{ id: 'desk-27', effective: 27 }],
      };
      const evidence = puzzleBytes(input, 'rotating-evidence', 16 * 4 * 24);
      const authentic: Buffer[] = [];
      const groups = Array.from({ length: 16 }, (_, i) => {
        const slots = shuffle([0, 1, 2, 3], puzzleBytes(input, `rotation-slots:${i}`, 12));
        const candidates = slots.map((keyIndex, slot) => {
          const offset = (i * 4 + slot) * 24;
          if (keyIndex === 0) authentic.push(evidence.subarray(offset, offset + 24));
          return {
            signer: definitions[keyIndex].id,
            ...signedRecord(keys[keyIndex], { group: i + 1, offset, length: 24 }),
          };
        });
        return { group: i + 1, candidates: shuffle(candidates, puzzleBytes(input, `rotation-order:${i}`, 12)) };
      });
      return {
        files: {
          'root.pem': publicPem(root),
          'policy.json': jsonFile(signedRecord(root, policy)),
          'manifests.json': jsonFile(groups),
          'evidence.bin': evidence,
        },
        answer: sha(Buffer.concat(authentic)),
      };
    },
  },
  'out-of-order-backup': {
    suggestedTools: ['Node.js · crypto.createDecipheriv()', 'Node.js · crypto.createHash()'],
    archiveNote: 'Authenticate each AES-256-GCM envelope using the hex key and the exact UTF-8 AAD vault:<index>. The manifest records the expected SHA-256 of each plaintext chunk. A previous revision may authenticate and still have a different digest.',
    solution: 'Authenticate candidate chunks with the supplied key, nonce, tag, and AAD. For each one-based index, select the plaintext matching the manifest digest. Concatenate those bytes in index order.',
    build(input) {
      const flag = Buffer.from(input.flag);
      const key = puzzleBytes(input, 'chunk-key', 32);
      const manifest: { index: number; sha256: string }[] = [];
      const chunks = Array.from({ length: 4 }, (_, i) => {
        const index = i + 1;
        const part = flag.subarray(Math.floor(flag.length * i / 4), Math.floor(flag.length * index / 4));
        const old = puzzleBytes(input, `chunk-old:${index}`, part.length);
        const aad = `vault:${index}`;
        manifest.push({ index, sha256: sha(part) });
        const extra = seal(key, puzzleBytes(input, `chunk-extra:${index}`, 12), aad, old);
        if (index === 4) {
          const damaged = Buffer.from(extra.ciphertext, 'base64');
          damaged[0] ^= 1;
          extra.ciphertext = b64(damaged);
        }
        return [
          { index, ...seal(key, puzzleBytes(input, `chunk-main:${index}`, 12), aad, part) },
          { index, ...extra },
        ];
      }).flat();
      return { files: {
        'content-key.hex': hex(key) + '\n',
        'manifest.json': jsonFile(manifest),
        'chunks.json': jsonFile(shuffle(chunks, puzzleBytes(input, 'chunk-order', 28))),
      } };
    },
  },
  'the-evidence-ledger': {
    suggestedTools: ['Node.js · crypto.verify()', 'Node.js · crypto.createHash()', 'Node.js · Buffer'],
    archiveNote: 'Check the Ed25519 signatures over decoded checkpoint bodies. Use RFC 9162 SHA-256 Merkle trees to verify which size-9 snapshot extends the trusted size-5 checkpoint, then build the inclusion path for receiptIndex. Submit JSON with root, consistency and inclusion. The two proof fields are arrays of hex hashes in RFC proof order.',
    solution: 'Verify the signed checkpoints and use the consistency proof to find the genuine append-only snapshot. Rebuild that snapshot from the decoded records and collect the inclusion path for the fixed zero-based receipt index.',
    checkpoint: 'JSON object containing root, consistency, and inclusion',
    build(input) {
      const authority = signer(input, 'evidence-root');
      const good = Array.from({ length: 9 }, (_, i) => Buffer.from(
        JSON.stringify({ receipt: i + 1, reference: hex(puzzleBytes(input, `evidence-receipt:${i}`, 12)) }),
      ));
      const fork = good.slice();
      fork[3] = Buffer.from(JSON.stringify({ receipt: 4, reference: hex(puzzleBytes(input, 'evidence-fork', 12)) }));
      const checkpoint = (tree: Buffer[]) => signedRecord(authority, { size: tree.length, root: merkleRoot(tree).toString('hex') });
      const receiptIndex = 5 + (puzzleBytes(input, 'ledger-index', 1)[0] % 4);
      const candidates = shuffle([good, fork].map((records) => ({
        checkpoint: checkpoint(records),
        consistency: consistencyPath(records, 5),
        records: records.map(b64),
      })), puzzleBytes(input, 'ledger-order', 4));
      return {
        files: {
          'ledger.pem': createPublicKey(authority).export({ type: 'spki', format: 'pem' }).toString(),
          'ledger.json': jsonFile({ trustedCheckpoint: checkpoint(good.slice(0, 5)), receiptIndex, candidates }),
        },
        answer: JSON.stringify({
          root: merkleRoot(good).toString('hex'),
          consistency: consistencyPath(good, 5),
          inclusion: inclusionPath(good, receiptIndex),
        }),
      };
    },
  },
};
