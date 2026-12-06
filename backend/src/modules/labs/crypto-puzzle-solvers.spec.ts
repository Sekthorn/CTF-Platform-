import {
  constants, createDecipheriv, createHash, createHmac, createPublicKey,
  generateKeyPairSync, hkdfSync, privateDecrypt, verify,
} from 'node:crypto';
import { getCryptographyPuzzle, matchesCryptographyAnswer } from './cryptography-puzzles';

type Files = Record<string, string | Buffer>;
type Envelope = { ciphertext: string; nonce: string; aad: string; tag: string };
type Signed = { body: string; signature: string };
type Share = { x: number; values: number[] };
const from64 = (input: string) => Buffer.from(input, 'base64');
const fromHex = (input: string) => Buffer.from(input.trim(), 'hex');
const text = (files: Files, name: string) => files[name].toString();
const json = (files: Files, name: string) => JSON.parse(text(files, name));
const digest = (data: string | Buffer) => createHash('sha256').update(data).digest('hex');
const hmac = (key: Buffer, data: Buffer) => createHmac('sha256', key).update(data).digest('hex');
const signatureValid = (key: string, record: Signed) => verify(null, from64(record.body), key, from64(record.signature));
const signedBody = (record: Signed) => JSON.parse(from64(record.body).toString());

function open(key: Buffer, envelope: Envelope) {
  const decipher = createDecipheriv('aes-256-gcm', key, fromHex(envelope.nonce));
  decipher.setAAD(Buffer.from(envelope.aad));
  decipher.setAuthTag(fromHex(envelope.tag));
  return Buffer.concat([decipher.update(from64(envelope.ciphertext)), decipher.final()]);
}

function unshift(text: string, shifts: number[]) {
  let i = 0;
  return text.replace(/[A-Za-z]/g, (char) => {
    const base = char >= 'a' ? 97 : 65;
    return String.fromCharCode(base + (char.charCodeAt(0) - base + 26 - shifts[i++ % shifts.length]) % 26);
  });
}

function interpolate(shares: Share[]) {
  const mod = (value: number) => ((value % 257) + 257) % 257;
  const factor = shares.map(({ x }) => {
    let numerator = 1;
    let denominator = 1;
    for (const other of shares.filter((share) => share.x !== x)) {
      numerator = mod(-other.x * numerator);
      denominator = mod((x - other.x) * denominator);
    }
    const inverse = Array.from({ length: 256 }, (_, i) => i + 1).find((n) => mod(n * denominator) === 1)!;
    return mod(numerator * inverse);
  });
  return Buffer.from(shares[0].values.map((_, i) =>
    mod(shares.reduce((total, item, j) => total + item.values[i] * factor[j], 0)),
  ));
}

const leaf = (record: string) => digest(Buffer.concat([Buffer.of(0), from64(record)]));
const pair = (left: string, right: string) => digest(Buffer.concat([Buffer.of(1), fromHex(left), fromHex(right)]));

function rootAndPath(records: string[], target: number) {
  let layer = records.map(leaf);
  let index = target;
  const proof: string[] = [];
  while (layer.length > 1) {
    const sibling = layer[index ^ 1];
    if (sibling) proof.push(sibling);
    const next: string[] = [];
    for (let i = 0; i < layer.length; i += 2) {
      next.push(i + 1 < layer.length ? pair(layer[i], layer[i + 1]) : layer[i]);
    }
    index = Math.floor(index / 2);
    layer = next;
  }
  return { root: layer[0], proof };
}

const solvers: Record<string, (files: Files) => string> = {
  'hex-telegram': (files) => fromHex(text(files, 'telegram.txt')).toString(),
  'base64-postcard': (files) => {
    const payload = text(files, 'postcard.log').trim().split('\n').map((line) => line.split(':'))
      .sort((a, b) => Number(a[0]) - Number(b[0])).map(([, part]) => part).join('');
    return JSON.parse(from64(payload).toString()).flag;
  },
  'clockwork-dispatch': (files) => {
    const [input, output] = text(files, 'maintenance.txt').split('\n');
    const offset = (output.charCodeAt(8) - input.charCodeAt(7) + 26) % 26;
    return unshift(text(files, 'dispatch.txt').trim(), [offset]);
  },
  'fingerprint-match': (files) => {
    const { digests, flagTemplate } = json(files, 'trusted.json');
    const parts = json(files, 'reports.json').map(({ group, reports }) => {
      const hits = reports.map(from64).filter((body: Buffer) => digest(body) === digests[group - 1]);
      expect(hits).toHaveLength(1);
      return JSON.parse(hits[0].toString()).part;
    });
    return flagTemplate.replace('<joined parts>', parts.join(''));
  },
  'the-split-dispatch': (files) => {
    const a = fromHex(text(files, 'dispatch-a.hex'));
    const b = fromHex(text(files, 'dispatch-b.hex'));
    return a.map((byte, i) => byte ^ b[i]).toString();
  },
  'keyword-dispatch': (files) => {
    const shifts = text(files, 'handover.txt').trim().split('\n').map((line) => line.charCodeAt(0) - 65);
    return unshift(text(files, 'ciphertext.txt').trim(), shifts);
  },
  'rail-yard': (files) => {
    const rails = text(files, 'rails.txt').trim().split('\n').map((line) => [...line.slice(2)]);
    return Array.from({ length: rails.flat().length }, (_, i) => rails[[0, 1, 2, 1][i % 4]].shift()).join('');
  },
  'grid-courier': (files) => {
    const grid = text(files, 'grid.txt').trim().split('\n').slice(1).map((row) => row.trim().split(/\s+/).slice(1));
    const value = text(files, 'coordinates.txt').trim().split(' ').map(([row, col]) => grid[Number(row) - 1][Number(col) - 1]).join('');
    return fromHex(value).toString();
  },
  'keyed-receipt': (files) => {
    const key = fromHex(text(files, 'key.hex'));
    const ids = json(files, 'receipts.json').filter(({ body, tag }) => hmac(key, from64(body)) === tag).map(({ id }) => id);
    expect(ids).toHaveLength(32);
    return ids.sort((a, b) => a - b).join(',');
  },
  'remainder-relay': (files) => Buffer.from(text(files, 'remainders.csv').trim().split('\n').slice(2).map((row) => {
    const [, a, b, c] = row.split(',').map(Number);
    return Array.from({ length: 256 }, (_, i) => i).find((n) => n % 5 === a && n % 7 === b && n % 11 === c)!;
  })).toString(),
  'trusted-manifest': (files) => {
    const key = text(files, 'trusted.pem');
    const fragments = new Map<string, Buffer>(json(files, 'fragments.json').map(from64).map((buf: Buffer) => [digest(buf), buf]));
    const parts = json(files, 'manifests.json').map(({ candidates }) => {
      const valid = candidates.filter((record: Signed) => signatureValid(key, record));
      expect(valid).toHaveLength(1);
      return fragments.get(signedBody(valid[0]).fragmentDigest)!;
    });
    return digest(Buffer.concat(parts));
  },
  'sealed-route': (files) => {
    const entry = text(files, 'dispatch.txt').match(/registered as (\w+)/)![1];
    const route = json(files, 'register.json').find((record) => record.entry === entry);
    return open(fromHex(text(files, 'key.hex')), {
      ...json(files, 'envelope.json'),
      ciphertext: Buffer.from(files['route.bin']).toString('base64'),
      aad: `${route.routeId}:${route.sequence}`,
    }).toString();
  },
  'branch-to-root': (files) => {
    const { records, index, root } = json(files, 'records.json');
    const computed = rootAndPath(records, index);
    expect(computed.root).toBe(root.toLowerCase());
    return computed.proof.join(',');
  },
  'dispatch-key': (files) => {
    const fields = json(files, 'parameters.json');
    const derive = (info: string) => Buffer.from(hkdfSync('sha256', fromHex(fields.ikm), fromHex(fields.salt), info, 32));
    const valid = json(files, 'indexes.json').filter(({ body, tag }) => hmac(derive(fields.verifyInfo), from64(body)) === tag);
    expect(valid).toHaveLength(1);
    return open(derive(fields.decryptInfo), json(files, signedBody(valid[0]).file)).toString();
  },
  'threshold-archive': (files) => interpolate(json(files, 'shares.json').shares.slice(1, 4)).toString(),
  'envelope-locker': (files) => {
    const { spkiFingerprint } = json(files, 'recipient.json');
    const key = Object.entries(files).filter(([name]) => name.endsWith('.pem')).map(([, key]) => key.toString())
      .find((privateKey) => digest(createPublicKey(privateKey).export({ type: 'spki', format: 'der' })) === spkiFingerprint)!;
    const contentKey = privateDecrypt({ key, padding: constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, Buffer.from(files['wrapped-key.bin']));
    return open(contentKey, json(files, 'envelope.json')).toString();
  },
  'dual-control-recovery': (files) => {
    const record = json(files, 'inventory.json');
    expect(signatureValid(text(files, 'inventory-key.pem'), record)).toBe(true);
    const { archiveId, date } = json(files, 'ticket.json');
    const revision = signedBody(record).find((entry) => entry.archiveId === archiveId && entry.date === date);
    const valid = json(files, 'shares.json').filter(({ id, body }) => revision.shares[id] === digest(from64(body)));
    expect(valid).toHaveLength(2);
    const key = interpolate(valid.map((share) => JSON.parse(from64(share.body).toString())));
    return open(key, json(files, revision.revision)).toString();
  },
  'the-rotating-signer': (files) => {
    const record = json(files, 'policy.json');
    expect(signatureValid(text(files, 'root.pem'), record)).toBe(true);
    const { release, delegatedKeys, revoked } = signedBody(record);
    const authorized = new Map(delegatedKeys.filter(({ id, namespace, from, to }) =>
      namespace === release.namespace && from <= release.epoch && to >= release.epoch &&
      !revoked.some(({ id: revokedId, effective }) => revokedId === id && effective <= release.epoch),
    ).map(({ id, pem }) => [id, pem]));
    const evidence = Buffer.from(files['evidence.bin']);
    const ranges = json(files, 'manifests.json').map(({ candidates }) => {
      const valid = candidates.filter(({ signer, ...signed }) => authorized.has(signer) && signatureValid(String(authorized.get(signer)), signed));
      expect(valid).toHaveLength(1);
      const { offset, length } = signedBody(valid[0]);
      return evidence.subarray(offset, offset + length);
    });
    return digest(Buffer.concat(ranges));
  },
  'out-of-order-backup': (files) => {
    const key = fromHex(text(files, 'content-key.hex'));
    const recovered = new Map<number, Buffer>();
    const manifest = json(files, 'manifest.json');
    for (const chunk of json(files, 'chunks.json')) {
      let plain: Buffer;
      try { plain = open(key, chunk); } catch { continue; }
      if (digest(plain) === manifest[chunk.index - 1].sha256) recovered.set(chunk.index, plain);
    }
    expect(recovered.size).toBe(4);
    return Buffer.concat([...recovered].sort((a, b) => a[0] - b[0]).map(([, bytes]) => bytes)).toString();
  },
  'the-evidence-ledger': (files) => {
    const { trustedCheckpoint, candidates, receiptIndex } = json(files, 'ledger.json');
    const key = text(files, 'ledger.pem');
    expect(signatureValid(key, trustedCheckpoint)).toBe(true);
    const trusted = signedBody(trustedCheckpoint);
    const valid = candidates.filter(({ checkpoint, records }) =>
      signatureValid(key, checkpoint) &&
      rootAndPath(records.slice(0, trusted.size), 0).root === trusted.root &&
      rootAndPath(records, 0).root === signedBody(checkpoint).root,
    );
    expect(valid).toHaveLength(1);
    const { records, consistency } = valid[0];
    const measured = [
      leaf(records[4]),
      leaf(records[5]),
      pair(leaf(records[6]), leaf(records[7])),
      rootAndPath(records.slice(0, 4), 0).root,
      leaf(records[8]),
    ];
    expect(consistency).toEqual(measured);
    const { root, proof: inclusion } = rootAndPath(records, receiptIndex);
    return JSON.stringify({ root, consistency, inclusion });
  },
  'roasters-receipts': (files) => {
    const { start, groups } = json(files, 'receipts.json');
    const receiptKey = fromHex(text(files, 'receipt-key.hex'));
    let head = start;
    for (const [index, group] of groups.entries()) {
      const valid = group.filter(({ body, tag }) => {
        const bytes = from64(body);
        const parsed = JSON.parse(bytes.toString());
        return parsed.sequence === index + 1 && parsed.previous === head && hmac(receiptKey, bytes) === tag;
      });
      expect(valid).toHaveLength(1);
      head = digest(from64(valid[0].body));
    }
    const key = Buffer.from(hkdfSync('sha256', receiptKey, fromHex(head), 'roaster/archive/v1', 32));
    return open(key, json(files, 'dispatch.json')).toString();
  },
  'gallery-release': (files) => {
    const curator = text(files, 'curator.pem');
    const release = text(files, 'release.pem');
    const assets = json(files, 'assets.json').map(from64);
    const panels = json(files, 'manifests.json').map((group) => {
      const approved = group.filter(({ body, curator: a, release: b }) =>
        signatureValid(curator, { body, signature: a }) && signatureValid(release, { body, signature: b }),
      );
      expect(approved).toHaveLength(1);
      const { assetDigest } = signedBody(approved[0]);
      return assets.find((asset: Buffer) => digest(asset) === assetDigest);
    });
    return digest(Buffer.concat(panels));
  },
  'blend-audit': (files) => {
    const signed = json(files, 'checkpoint.json');
    expect(signatureValid(text(files, 'audit.pem'), signed)).toBe(true);
    const { root, positions, size } = signedBody(signed);
    const matches = json(files, 'batches.json').filter((batch) => batch.length === size && rootAndPath(batch, 0).root === root);
    expect(matches).toHaveLength(1);
    const paths = positions.flatMap((position) => rootAndPath(matches[0], position).proof);
    return digest(Buffer.concat(paths.map(fromHex)));
  },
  'parity-vault': (files) => {
    const signed = json(files, 'manifest.json');
    expect(signatureValid(text(files, 'keeper.pem'), signed)).toBe(true);
    const manifest = signedBody(signed);
    const shards = manifest.digests.map((_, i) => Buffer.from(files[`shard-${i + 1}.bin`]));
    const damaged = shards.map((shard, i) => digest(shard) !== manifest.digests[i]);
    expect(damaged.filter(Boolean)).toHaveLength(1);
    const recovered = Buffer.from(files['parity.bin']);
    expect(digest(recovered)).toBe(manifest.parityDigest);
    shards.forEach((shard, i) => { if (!damaged[i]) shard.forEach((byte, j) => { recovered[j] ^= byte; }); });
    const index = damaged.indexOf(true);
    expect(digest(recovered)).toBe(manifest.digests[index]);
    shards[index] = recovered;
    return open(fromHex(text(files, 'key.hex')), {
      ...manifest,
      ciphertext: Buffer.concat(shards).toString('base64'),
    }).toString().split('\0')[0];
  },
  'domain-junction': (files) => {
    const ticket = json(files, 'ticket.json');
    const ikm = fromHex(ticket.ikm);
    const matched = json(files, 'records.json').map((group, index) => {
      const role = ticket.roles[index];
      const key = Buffer.from(hkdfSync('sha256', ikm, fromHex(ticket.salt), 'junction/role/' + role, 32));
      const valid = group.filter(({ body, tag }) => {
        const bytes = from64(body);
        const record = JSON.parse(bytes.toString());
        return record.role === role && record.sequence === index + 1 && record.session === ticket.session &&
          hmac(key, bytes) === tag;
      });
      expect(valid).toHaveLength(1);
      return from64(valid[0].body).toString();
    });
    const salt = fromHex(digest(matched.join('\n')));
    const key = Buffer.from(hkdfSync('sha256', ikm, salt, 'junction/content/v1', 32));
    return open(key, json(files, 'envelope.json')).toString();
  },
  'clockwork-capsules': (files) => {
    const signed = json(files, 'schedule.json');
    expect(signatureValid(text(files, 'clock.pem'), signed)).toBe(true);
    const { modulus, firstSeed, steps } = signedBody(signed);
    const n = BigInt('0x' + modulus);
    let seed = firstSeed;
    let output = '';
    for (const [index, step] of steps.entries()) {
      let result = BigInt('0x' + seed);
      for (let round = 0; round < step.rounds; round++) result = result ** 2n % n;
      const key = fromHex(digest(fromHex(result.toString(16).padStart(32, '0'))));
      output = open(key, json(files, step.file)).toString();
      if (index < steps.length - 1) seed = JSON.parse(output).nextSeed;
    }
    return output;
  },
  'witness-quorum': (files) => {
    const policy = json(files, 'policy.json');
    const votes = new Map<string, Set<number>>();
    for (const ballot of json(files, 'ballots.json')) {
      if (!signatureValid(policy.witnesses[ballot.witness], ballot) || signedBody(ballot).size !== policy.size) continue;
      const voters = votes.get(ballot.body) ?? new Set<number>();
      voters.add(ballot.witness);
      votes.set(ballot.body, voters);
    }
    const qualified = [...votes].filter(([, keys]) => keys.size >= policy.requiredWitnesses);
    expect(qualified).toHaveLength(1);
    const { root } = JSON.parse(from64(qualified[0][0]).toString());
    const snapshot = json(files, 'snapshots.json').find((candidate) => rootAndPath(candidate, 0).root === root);
    expect(snapshot).toBeDefined();
    const { proof } = rootAndPath(snapshot, policy.index);
    return digest(Buffer.concat([root, ...proof].map(fromHex)));
  },
};

describe('Competition challenge reference solves', () => {
  let rsaKeys: string[];
  beforeAll(() => {
    rsaKeys = Array.from({ length: 3 }, () => generateKeyPairSync('rsa', { modulusLength: 2048 })
      .privateKey.export({ type: 'pkcs8', format: 'pem' }).toString());
  });

  it.each(Object.keys(solvers))('solves %s from player artifacts on ten variants', (slug) => {
    const puzzle = getCryptographyPuzzle(slug)!;
    for (let variant = 0; variant < 10; variant++) {
      const flag = `WEBSEC{${slug.replace(/-/g, '_')}_${digest(slug + variant).slice(0, 16)}}`;
      const input = { flag, secret: 'test-secret-for-competition-fixtures', run: `run:${variant}`, rsaKeys };
      const pack = puzzle.build(input);
      const result = solvers[slug](pack.files);
      if (puzzle.checkpoint) {
        expect(matchesCryptographyAnswer(slug, pack.answer!, result)).toBe(true);
        expect(matchesCryptographyAnswer(slug, pack.answer!, 'incorrect answer')).toBe(false);
      } else {
        expect(result).toBe(flag);
        expect(Object.values(pack.files).every((file) => !file.includes(flag))).toBe(true);
      }
    }
  });
});
