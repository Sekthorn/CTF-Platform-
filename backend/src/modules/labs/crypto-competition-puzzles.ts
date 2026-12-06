import { hkdfSync } from 'node:crypto';
import {
  b64, hex, inclusionPath, jsonFile, mac, merkleRoot, publicPem, puzzleBytes,
  seal, sha, shuffle, signedRecord, signer, type PuzzleDefinition,
} from './crypto-puzzle-utils';

function deriveKey(key: Buffer, salt: Buffer, purpose: string) {
  return Buffer.from(hkdfSync('sha256', key, salt, purpose, 32));
}

function proofDigest(paths: string[][]) {
  return sha(Buffer.concat(paths.flat().map((node) => Buffer.from(node, 'hex'))));
}

function capsuleKey(seed: bigint, modulus: bigint, rounds: number) {
  let value = seed;
  for (let i = 0; i < rounds; i++) value = value * value % modulus;
  return Buffer.from(sha(Buffer.from(value.toString(16).padStart(32, '0'), 'hex')), 'hex');
}

export const competitionPuzzles: Record<string, PuzzleDefinition> = {
  'roasters-receipts': {
    suggestedTools: ['Node.js · crypto.createHmac() and createHash()', 'Node.js · crypto.hkdfSync()', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'Verify HMAC-SHA256 over every Base64-decoded receipt body using receipt-key.hex. Follow the SHA-256 chain from the stated opening digest, in sequence. HKDF-SHA256 uses that same key as input keying material, the final receipt digest decoded from hex as salt, UTF-8 info roaster/archive/v1, and 32 output bytes. Open the AES-256-GCM envelope.',
    solution: 'Validate the tag and predecessor for each numbered receipt group. Hash the chosen raw body to advance the chain. Use the final digest with the specified HKDF parameters to open dispatch.json.',
    build(input) {
      const key = puzzleBytes(input, 'roaster:receipt-key', 32);
      const start = sha(puzzleBytes(input, 'roaster:opening', 24));
      let head = start;
      const rows = Array.from({ length: 8 }, (_, index) => {
        const sequence = index + 1;
        const body = JSON.stringify({
          sequence,
          previous: head,
          receipt: hex(puzzleBytes(input, `roaster:member:${sequence}`, 12)),
        });
        const wrongChain = JSON.stringify({ sequence, previous: sha(body), receipt: hex(puzzleBytes(input, `roaster:detour:${sequence}`, 12)) });
        const entries = [
          { body: b64(body), tag: mac(key, body) },
          { body: b64(wrongChain), tag: mac(key, wrongChain) },
          { body: b64(body.replace('receipt', 'credit')), tag: mac(key, body) },
        ];
        head = sha(body);
        return shuffle(entries, puzzleBytes(input, `roaster:order:${sequence}`, 8));
      });
      const contentKey = deriveKey(key, Buffer.from(head, 'hex'), 'roaster/archive/v1');
      return { files: {
        'receipt-key.hex': hex(key) + '\n',
        'receipts.json': jsonFile({ start, groups: rows }),
        'dispatch.json': jsonFile(seal(contentKey, puzzleBytes(input, 'roaster:nonce', 12), 'roaster:dispatch:v1', input.flag)),
      } };
    },
  },
  'gallery-release': {
    suggestedTools: ['Node.js · crypto.verify()', 'Node.js · crypto.createHash()'],
    archiveNote: 'Two independent Ed25519 approvals are required for each numbered gallery panel. Verify both detached signatures over the exact decoded body. Match the manifest’s asset digest to a decoded asset, then join the approved assets in panel order and submit the SHA-256 hex digest of the joined bytes.',
    solution: 'Use curator.pem and release.pem to verify both signatures. Reject every one-signature candidate. Match each approved manifest to the actual asset bytes and compute one digest over the ordered panels.',
    checkpoint: 'SHA-256 digest of the approved gallery, in hex',
    build(input) {
      const curator = signer(input, 'gallery:curator');
      const release = signer(input, 'gallery:release');
      const decoy = signer(input, 'gallery:retired');
      const assets: Buffer[] = [];
      const approved: Buffer[] = [];
      const groups = Array.from({ length: 12 }, (_, index) => {
        const panel = index + 1;
        const parts = [0, 1, 2].map((slot) => puzzleBytes(input, `gallery:asset:${panel}:${slot}`, 24));
        assets.push(...parts);
        approved.push(parts[0]);
        const candidates = parts.map((part, slot) => {
          const manifest = { panel, assetDigest: sha(part) };
          const left = signedRecord(slot === 2 ? decoy : curator, manifest);
          const right = signedRecord(slot === 1 ? decoy : release, manifest);
          return { body: left.body, curator: left.signature, release: right.signature };
        });
        return shuffle(candidates, puzzleBytes(input, `gallery:order:${panel}`, 8));
      });
      return {
        files: {
          'curator.pem': publicPem(curator),
          'release.pem': publicPem(release),
          'manifests.json': jsonFile(groups),
          'assets.json': jsonFile(shuffle(assets, puzzleBytes(input, 'gallery:assets', 140)).map(b64)),
        },
        answer: sha(Buffer.concat(approved)),
      };
    },
  },
  'blend-audit': {
    suggestedTools: ['Node.js · crypto.verify()', 'Node.js · crypto.createHash()', 'Node.js · Buffer'],
    archiveNote: 'Verify the signed inventory checkpoint using audit.pem. Build the RFC 9162 SHA-256 Merkle tree for each candidate batch of Base64 records. Locate the batch matching the checkpoint, then construct inclusion paths for the listed zero-based positions. Concatenate the decoded path hashes in requested position order, leaf to root within each path, and hash the result.',
    solution: 'Verify the audit signature and reconstruct each batch root from raw records. Use the matching batch to compute both inclusion paths. Hash the concatenated raw proof nodes as specified.',
    checkpoint: 'SHA-256 digest of the combined inclusion paths, in hex',
    build(input) {
      const auditor = signer(input, 'blend:auditor');
      const batches = Array.from({ length: 3 }, (_, batch) => Array.from({ length: 12 }, (_, index) =>
        Buffer.from(JSON.stringify({ position: index, lot: hex(puzzleBytes(input, `blend:${batch}:${index}`, 12)) })),
      ));
      const selected = batches[puzzleBytes(input, 'blend:selection', 1)[0] % batches.length];
      const entropy = puzzleBytes(input, 'blend:positions', 2);
      const positions = [entropy[0] % 6, 6 + entropy[1] % 6];
      return {
        files: {
          'audit.pem': publicPem(auditor),
          'checkpoint.json': jsonFile(signedRecord(auditor, { size: selected.length, root: shaRoot(selected), positions })),
          'batches.json': jsonFile(shuffle(batches, puzzleBytes(input, 'blend:order', 8)).map((batch) => batch.map(b64))),
        },
        answer: proofDigest(positions.map((index) => inclusionPath(selected, index))),
      };
    },
  },
  'parity-vault': {
    suggestedTools: ['Node.js · crypto.verify() and createHash()', 'Node.js · Buffer and bytewise XOR', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'Verify the Ed25519 signature over the decoded manifest body. Compare the shard SHA-256 digests. Recover exactly one invalid shard by XORing the parity bytes with all authentic shards. Concatenate shards in index order and open the AES-256-GCM envelope. The plaintext is UTF-8 before the first NUL byte.',
    solution: 'Identify the damaged shard using the signed digests, reconstruct it using parity, then compare its digest before opening the fully reassembled ciphertext.',
    build(input) {
      const keeper = signer(input, 'parity:keeper');
      const key = puzzleBytes(input, 'parity:key', 32);
      const padded = Buffer.alloc(256);
      padded.write(input.flag);
      const { ciphertext, ...parameters } = seal(key, puzzleBytes(input, 'parity:nonce', 12), 'vault:restore:v1', padded);
      const bytes = Buffer.from(ciphertext, 'base64');
      const shards = Array.from({ length: 4 }, (_, i) => bytes.subarray(i * 64, (i + 1) * 64));
      const parity = Buffer.alloc(64);
      for (const shard of shards) shard.forEach((byte, index) => { parity[index] ^= byte; });
      const digests = shards.map(sha);
      const damaged = puzzleBytes(input, 'parity:damage', 2);
      const copies = shards.map((shard) => Buffer.from(shard));
      copies[damaged[0] % copies.length][damaged[1] % parity.length] ^= 1;
      return { files: {
        'keeper.pem': publicPem(keeper),
        'manifest.json': jsonFile(signedRecord(keeper, { ...parameters, digests, parityDigest: sha(parity) })),
        'key.hex': hex(key) + '\n',
        'parity.bin': parity,
        ...Object.fromEntries(copies.map((copy, i) => [`shard-${i + 1}.bin`, copy])),
      } };
    },
  },
  'domain-junction': {
    suggestedTools: ['Node.js · crypto.hkdfSync()', 'Node.js · crypto.createHmac() and createHash()', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'The ticket names a session and the expected role for every one-based sequence. Derive each role key from the ticket’s hex IKM and salt using HKDF-SHA256 and UTF-8 info junction/role/<role>, 32 bytes. Check HMAC-SHA256 over original decoded bodies. The transcript is the authentic bodies in sequence, joined with a single LF and no trailing LF. Use its SHA-256 bytes as salt with the same IKM and info junction/content/v1 to derive the envelope key.',
    solution: 'For each sequence, check the declared session and required role as well as the MAC. Reject valid tags for the wrong context. Join the accepted raw bytes and derive the AES-GCM key from the verified transcript.',
    build(input) {
      const ikm = puzzleBytes(input, 'junction:ikm', 32);
      const salt = puzzleBytes(input, 'junction:salt', 16);
      const session = hex(puzzleBytes(input, 'junction:session', 8));
      const roles = ['sender', 'receiver', 'sender', 'receiver', 'receiver', 'sender'];
      const accepted: string[] = [];
      const groups = roles.map((role, index) => {
        const sequence = index + 1;
        const other = role === 'sender' ? 'receiver' : 'sender';
        const make = (kind: string, role: string, session: string) => {
          const body = JSON.stringify({ session, sequence, role, payload: hex(puzzleBytes(input, `junction:${sequence}:${kind}`, 16)) });
          return { raw: body, body: b64(body), tag: mac(deriveKey(ikm, salt, 'junction/role/' + role), body) };
        };
        const correct = make('primary', role, session);
        accepted.push(correct.raw);
        return shuffle([
          correct, make('old-session', role, 'ARCHIVE'), make('wrong-role', other, session),
        ].map(({ body, tag }) => ({ body, tag })), puzzleBytes(input, `junction:order:${sequence}`, 8));
      });
      const key = deriveKey(ikm, Buffer.from(sha(accepted.join('\n')), 'hex'), 'junction/content/v1');
      return { files: {
        'ticket.json': jsonFile({ session, roles, ikm: hex(ikm), salt: hex(salt) }),
        'records.json': jsonFile(groups),
        'envelope.json': jsonFile(seal(key, puzzleBytes(input, 'junction:nonce', 12), 'junction:final', input.flag)),
      } };
    },
  },
  'clockwork-capsules': {
    suggestedTools: ['Node.js · BigInt', 'Node.js · crypto.verify() and createHash()', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'Verify the signed schedule with clock.pem. Each step repeatedly squares its seed modulo the declared modulus for that step’s exact round count. Encode the result as exactly 16 big-endian bytes and use its SHA-256 digest as the AES-256-GCM key. The first seed is in the schedule. Each opened intermediate capsule supplies the next seed as hex.',
    solution: 'Verify the schedule, then evaluate the declared modular sequence from its starting seed. Derive the envelope key from the fixed-width residue. Authenticate each capsule and carry its nextSeed into the following step.',
    build(input) {
      const clock = signer(input, 'clockwork:schedule');
      const modulus = 2n ** 127n - 1n;
      const seedValues = Array.from({ length: 3 }, (_, i) =>
        BigInt('0x' + hex(puzzleBytes(input, `clockwork:seed:${i}`, 15))) + 2n);
      const rounds = [576, 1357, 2077];
      const filenames = ['cadence.json', 'middle.json', 'final.json'];
      const files = Object.fromEntries(filenames.map((name, i) => [
        name,
        jsonFile(seal(
          capsuleKey(seedValues[i], modulus, rounds[i]),
          puzzleBytes(input, `clockwork:nonce:${i}`, 12), `clockwork:${i + 1}`,
          i < 2 ? JSON.stringify({ nextSeed: seedValues[i + 1].toString(16) }) : input.flag,
        )),
      ]));
      return { files: {
        'clock.pem': publicPem(clock),
        'schedule.json': jsonFile(signedRecord(clock, {
          modulus: modulus.toString(16),
          firstSeed: seedValues[0].toString(16),
          steps: filenames.map((file, i) => ({ file, rounds: rounds[i] })),
        })),
        ...files,
      } };
    },
  },
  'witness-quorum': {
    suggestedTools: ['Node.js · crypto.verify()', 'Node.js · Set', 'Node.js · crypto.createHash()'],
    archiveNote: 'The policy lists the accepted receipt index, checkpoint size, and required number of distinct witnesses. Verify every Ed25519 signature over the decoded checkpoint body and count each witness once per identical body. From the snapshot matching the accepted checkpoint, compute the RFC 9162 inclusion path. Submit the SHA-256 of the decoded root bytes followed by the decoded proof hashes, in leaf-to-root order.',
    solution: 'Verify witness signatures and group identical checkpoint bytes. Apply the size constraint and count distinct authorized keys. Rebuild and match the winning root, then hash the root and ordered inclusion nodes.',
    checkpoint: 'SHA-256 digest of the accepted root and receipt proof, in hex',
    build(input) {
      const witnesses = Array.from({ length: 4 }, (_, i) => signer(input, `quorum:witness:${i}`));
      const snapshots = [0, 1].map((candidate) => Array.from({ length: 11 }, (_, index) =>
        Buffer.from(JSON.stringify({ index, record: b64(puzzleBytes(input, `quorum:${candidate}:${index}`, 14)) })),
      ));
      const good = snapshots[puzzleBytes(input, 'quorum:selection', 1)[0] % snapshots.length];
      const other = snapshots.find((snapshot) => snapshot !== good)!;
      const index = puzzleBytes(input, 'quorum:receipt', 1)[0] % good.length;
      const vote = (witness: number, snapshot: Buffer[]) => ({
        witness,
        ...signedRecord(witnesses[witness], { size: snapshot.length, root: shaRoot(snapshot) }),
      });
      const ballots = [
        vote(0, good), vote(1, good), vote(3, good),
        vote(0, other), vote(0, other), vote(2, other),
        vote(0, good.slice(0, 8)), vote(1, good.slice(0, 8)), vote(2, good.slice(0, 8)),
      ];
      return {
        files: {
          'policy.json': jsonFile({ index, size: 11, requiredWitnesses: 3, witnesses: witnesses.map(publicPem) }),
          'ballots.json': jsonFile(shuffle(ballots, puzzleBytes(input, 'quorum:ballot-order', 32))),
          'snapshots.json': jsonFile(shuffle(snapshots, puzzleBytes(input, 'quorum:snapshot-order', 4)).map((snapshot) => snapshot.map(b64))),
        },
        answer: proofDigest([[shaRoot(good), ...inclusionPath(good, index)]]),
      };
    },
  },
};

function shaRoot(records: Buffer[]) {
  return merkleRoot(records).toString('hex');
}
