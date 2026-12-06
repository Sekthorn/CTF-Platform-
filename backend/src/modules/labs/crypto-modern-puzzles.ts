import { constants, createPublicKey, hkdfSync, publicEncrypt } from 'node:crypto';
import {
  b64, hex, inclusionPath, jsonFile, mac, merkleRoot, publicPem,
  puzzleBytes, seal, sha, shares, shuffle, signedRecord, signer, type PuzzleDefinition,
} from './crypto-puzzle-utils';

export const modernPuzzles: Record<string, PuzzleDefinition> = {
  'trusted-manifest': {
    suggestedTools: ['Node.js · crypto.verify()', 'Node.js · crypto.createHash()'],
    archiveNote: 'Use trusted.pem to verify the Ed25519 signature over each Base64-decoded body. A record body contains fragmentDigest. Match it by SHA-256 to a decoded fragment in fragments.json. Join the authentic fragments in ascending group order and submit the SHA-256 hex digest.',
    solution: 'Verify each detached signature using the pinned key and original bytes. Match the authentic manifest in each group to its fragmentDigest, concatenate the raw fragments in group order, and hash the full bundle.',
    checkpoint: 'SHA-256 digest of the authentic bundle, in hex',
    build(input) {
      const trusted = signer(input, 'manifest-trusted');
      const unrelated = signer(input, 'manifest-unrelated');
      const fragments: string[] = [];
      const authentic: Buffer[] = [];
      const groups = Array.from({ length: 16 }, (_, i) => {
        const parts = [0, 1, 2].map((slot) => puzzleBytes(input, `manifest-fragment:${i}:${slot}`, 20));
        authentic.push(parts[0]);
        fragments.push(...parts.map(b64));
        const records = parts.map((part) => ({ group: i + 1, fragmentDigest: sha(part) }));
        const modified = { ...signedRecord(trusted, records[0]), body: b64(JSON.stringify(records[1])) };
        const candidates = shuffle(
          [signedRecord(trusted, records[0]), modified, signedRecord(unrelated, records[2])],
          puzzleBytes(input, `manifest-order:${i}`, 8),
        );
        return { group: i + 1, candidates };
      });
      return {
        files: {
          'trusted.pem': publicPem(trusted),
          'manifests.json': jsonFile(groups),
          'fragments.json': jsonFile(shuffle(fragments, puzzleBytes(input, 'fragment-order', 188))),
        },
        answer: sha(Buffer.concat(authentic)),
      };
    },
  },
  'sealed-route': {
    suggestedTools: ['Node.js · crypto.createDecipheriv()', 'Node.js · Buffer'],
    archiveNote: 'Use AES-256-GCM. The envelope gives a hex nonce and tag. The ciphertext is route.bin. Read the dispatch notice and register to build AAD as UTF-8 route ID, a colon, then sequence in decimal without padding or a newline.',
    solution: 'Find the dispatch notice entry in the relay register, reconstruct the exact route:sequence AAD, then authenticate and decrypt the binary envelope with key.hex.',
    build(input) {
      const key = puzzleBytes(input, 'route-key', 32);
      const register = [
        { entry: 'A17', routeId: 'NORTH', sequence: 74 },
        { entry: 'B06', routeId: 'COAST', sequence: 9 },
        { entry: 'C12', routeId: 'EAST', sequence: 158 },
      ];
      const { entry, routeId, sequence } = register[puzzleBytes(input, 'route-selection', 1)[0] % register.length];
      const { nonce, tag, ciphertext } = seal(key, puzzleBytes(input, 'route-nonce', 12), `${routeId}:${sequence}`, input.flag);
      return { files: {
        'dispatch.txt': `Recover the dispatch registered as ${entry}.\nAAD example for a separate record: SOUTH:27\n`,
        'register.json': jsonFile(register),
        'envelope.json': jsonFile({ nonce, tag }),
        'route.bin': Buffer.from(ciphertext, 'base64'),
        'key.hex': hex(key) + '\n',
      } };
    },
  },
  'branch-to-root': {
    suggestedTools: ['Python 3 · hashlib.sha256()', 'Python 3 · base64 and json'],
    archiveNote: 'Decode the records from Base64 without changing their bytes. Use the leaf order, zero-based index and trusted SHA-256 root. RFC 9162 prefixes leaf hashes with byte 0 and node hashes with byte 1. Submit sibling hashes from leaf to root, comma-separated.',
    solution: 'Rebuild the Merkle tree from the canonical leaves. Verify the root, then collect sibling hashes from the given leaf index upward. Submit the ordered hashes as hex.',
    checkpoint: 'Sibling hashes in order, comma-separated hex',
    build(input) {
      const records = Array.from({ length: 8 }, (_, index) => Buffer.from(
        JSON.stringify({ index, entry: b64(puzzleBytes(input, `branch-entry:${index}`, 12)) }),
      ));
      const index = puzzleBytes(input, 'branch-index', 1)[0] % records.length;
      const example = ['A', 'B', 'C'].map((value) => Buffer.from(value));
      return {
        files: {
          'records.json': jsonFile({ records: records.map(b64), index, root: hex(merkleRoot(records)) }),
          'example.json': jsonFile({ records: example.map(b64), index: 1, root: hex(merkleRoot(example)), proof: inclusionPath(example, 1) }),
        },
        answer: inclusionPath(records, index).join(','),
      };
    },
  },
  'dispatch-key': {
    suggestedTools: ['Node.js · crypto.hkdfSync()', 'Node.js · crypto.createHmac()', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'Derive two 32-byte keys with HKDF-SHA256. parameters.json gives IKM and salt in hex and the exact UTF-8 info labels. Verify HMAC-SHA256 on the decoded index bodies. The verified index locates an AES-256-GCM envelope.',
    solution: 'Derive the index-authentication key and verify the candidate indexes. Derive the content-encryption key with the second label and open the envelope named by the valid index.',
    build(input) {
      const ikm = puzzleBytes(input, 'dispatch-ikm', 32);
      const salt = puzzleBytes(input, 'dispatch-salt', 16);
      const verifyInfo = 'relay/index-auth';
      const decryptInfo = 'relay/content-encryption';
      const derive = (info: string) => Buffer.from(hkdfSync('sha256', ikm, salt, info, 32));
      const verify = derive(verifyInfo);
      const decrypt = derive(decryptInfo);
      const selected = (puzzleBytes(input, 'dispatch-file', 1)[0] % 2) + 1;
      const indexes = [1, 2].map((version) => {
        const body = JSON.stringify({ file: `bundle-${version}.json` });
        return { body: b64(body), tag: mac(verify, version === selected ? body : body + '\n') };
      });
      const exampleKey = Buffer.from(hkdfSync('sha256', 'practice input', 'practice salt', 'practice info', 32));
      return { files: {
        'parameters.json': jsonFile({ ikm: hex(ikm), salt: hex(salt), verifyInfo, decryptInfo }),
        'indexes.json': jsonFile(indexes),
        'bundle-1.json': jsonFile(seal(decrypt, puzzleBytes(input, 'dispatch-nonce:1', 12), 'bundle:1', selected === 1 ? input.flag : 'Archived practice copy.')),
        'bundle-2.json': jsonFile(seal(decrypt, puzzleBytes(input, 'dispatch-nonce:2', 12), 'bundle:2', selected === 2 ? input.flag : 'Archived practice copy.')),
        'example.json': jsonFile({ ikm: hex(Buffer.from('practice input')), salt: hex(Buffer.from('practice salt')), info: 'practice info', key: hex(exampleKey) }),
      } };
    },
  },
  'threshold-archive': {
    suggestedTools: ['Python 3 · pow() for field arithmetic', 'Python 3 · json'],
    archiveNote: 'You have five shares. Use any three distinct x values. Interpolate each column independently at x = 0 in the field modulo 257. Recovered values stand for ASCII bytes.',
    solution: 'Use modular Lagrange interpolation at x=0. Take three distinct share indices, interpolate each column modulo 257, and decode the resulting bytes.',
    build: (input) => ({ files: {
      'shares.json': jsonFile({ field: 257, threshold: 3, shares: shares(input, Buffer.from(input.flag), 3, 5, 'threshold') }),
      'example.json': jsonFile({ field: 257, sample: [{ x: 1, y: 104 }, { x: 2, y: 131 }, { x: 3, y: 168 }], resultAtZero: 87 }),
    } }),
  },
  'envelope-locker': {
    suggestedTools: ['Node.js · crypto.createPublicKey()', 'Node.js · crypto.privateDecrypt()', 'Node.js · crypto.createDecipheriv()'],
    archiveNote: 'Identify the recipient by the SHA-256 digest of the DER SubjectPublicKeyInfo exported from a supplied private key. Open wrapped-key.bin using RSA-OAEP with SHA-256, MGF1 SHA-256, and an empty label. Then use the result as an AES-256-GCM key.',
    solution: 'Match the recipient fingerprint by exporting each training key’s public part as SPKI DER. Unwrap the content key with the matched RSA key, then authenticate and decrypt the JSON envelope.',
    needsRsaKeys: true,
    build(input) {
      const keys = input.rsaKeys!;
      const recipient = puzzleBytes(input, 'rsa-recipient', 1)[0] % keys.length;
      const publicKey = createPublicKey(keys[recipient]);
      const key = puzzleBytes(input, 'rsa-content-key', 32);
      // Encrypt a fresh session key with the recipient's training key. The OAEP encoding is randomized.
      const wrapped = input.rsaWrapped
        ? Buffer.from(input.rsaWrapped, 'base64')
        : publicEncrypt({ key: publicKey, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, key);
      return { files: {
        'recipient.json': jsonFile({ spkiFingerprint: sha(publicKey.export({ format: 'der', type: 'spki' })) }),
        ...Object.fromEntries(keys.map((pem, i) => [`training-key-${i + 1}.pem`, pem])),
        'wrapped-key.bin': wrapped,
        'envelope.json': jsonFile(seal(key, puzzleBytes(input, 'rsa-envelope-nonce', 12), 'relay:recipient', input.flag)),
      } };
    },
  },
};
