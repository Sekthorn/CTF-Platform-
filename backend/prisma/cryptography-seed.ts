import { ChallengeDifficulty, ChallengeStatus, PrismaClient } from '@prisma/client';
import { seedCryptographyKnowledge } from './cryptography-knowledge-seed';

const category = {
  name: 'Cryptography',
  slug: 'cryptography',
  description: 'Recover messages and verify evidence with cryptographic puzzles.',
};

function challenge(
  difficulty: ChallengeDifficulty,
  points: number,
  slug: string,
  title: string,
  description: string,
  hints: [string, string][],
) {
  return { difficulty, points, slug, title, description, hints };
}

const beginner = challenge.bind(null, ChallengeDifficulty.BEGINNER, 50);
const easy = challenge.bind(null, ChallengeDifficulty.EASY, 100);
const medium = challenge.bind(null, ChallengeDifficulty.MEDIUM, 250);
const hard = challenge.bind(null, ChallengeDifficulty.HARD, 500);

const challenges: ReturnType<typeof challenge>[] = [
  {
    slug: 'hex-telegram',
    title: 'Hex Telegram',
    description: 'The relay lost its text display. The maintenance printer still works, and its export contains only 0–9 and A–F. Recover the original telegram.',
    difficulty: ChallengeDifficulty.BEGINNER,
    points: 50,
    hints: [
      ['Read the printer output', 'Read the file in pairs.'],
      ['Identify the unit', 'Each pair represents one byte.'],
      ['Check the first bytes', '57 45 42 reads WEB in ASCII.'],
    ],
  },
  {
    slug: 'the-split-dispatch',
    title: 'The Split Dispatch',
    description: 'A relay divided its final dispatch between two archives. Reconstruct it from the two files.',
    difficulty: ChallengeDifficulty.EASY,
    points: 100,
    hints: [
      ['Read the format', 'Decode both files and compare their byte counts.'],
      ['Combine the bytes', 'XOR matching byte positions. 1B XOR 4C gives 57, which is W in ASCII.'],
    ],
  },
  beginner('base64-postcard', 'Base64 Postcard', 'The mail gateway packed an attachment into numbered log lines. Unpack it and retrieve the postcard.', [
    ['Find the order', 'The sequence numbers preserve the original order.'],
    ['Decode the payload', 'Join the data after the line labels and decode standard Base64.'],
    ['Find the flag', 'Read the flag field in the resulting JSON.'],
  ]),
  beginner('clockwork-dispatch', 'Clockwork Dispatch', 'An old dispatch terminal rotated its alphabet. The maintenance log captured one test pair. Use it to read the dispatch.', [
    ['Compare the letters', 'Compare each input letter with its recorded output.'],
    ['Reverse the shift', 'Move backward seven letters, wrapping around the alphabet.'],
    ['Keep the shape', 'Keep case, braces, underscores, and digits as recorded.'],
  ]),
  beginner('fingerprint-match', 'Fingerprint Match', 'An incident report arrived in numbered fragments. Recover the authentic version using the archive’s fingerprints.', [
    ['Compare groups', 'Each fragment group has one trusted fingerprint.'],
    ['Hash raw bytes', 'Use SHA-256 on the Base64-decoded report bytes.'],
    ['Join the parts', 'Read the part field of each matching report. Use the flag template.'],
  ]),
  easy('keyword-dispatch', 'Keyword Dispatch', 'A desk operator used a repeating keyword to shift a dispatch. The five lines of the handover note are in filing order.', [
    ['Read the initials', 'The first character of each handover entry spells the keyword.'],
    ['Reverse the shifts', 'Repeat the keyword across the letters and subtract each key letter’s shift.'],
  ]),
  easy('rail-yard', 'Rail Yard', 'The dispatch was written in a zigzag across three rails. The archive recorded each rail as a separate line.', [
    ['Follow the zigzag', 'The dispatch was rearranged across three rows.'],
    ['Read one character per step', 'Repeat rails 1, 2, 3, 2 and read the next character from each visited rail.'],
  ]),
  easy('grid-courier', 'Grid Courier', 'A courier left a chain of coordinate pairs and a lookup grid. Recover the dispatch.', [
    ['Read the grid', 'The first digit identifies the row and the second identifies the column.'],
    ['Decode the result', 'The recovered symbols form a hexadecimal byte stream.'],
  ]),
  easy('keyed-receipt', 'Keyed Receipt', 'A batch mixes recorded receipts with altered copies. Recover the exact list of authentic receipts.', [
    ['Use the issued key', 'Decode the key from hex and use it with HMAC-SHA256.'],
    ['Build the result', 'Compare the tag over each decoded body, then sort every matching ID numerically.'],
  ]),
  easy('remainder-relay', 'Remainder Relay', 'Three counters recorded only the remainders of each dispatch byte. Reconstruct the original bytes.', [
    ['Find the range', 'An original byte is between 0 and 255.'],
    ['Use all three columns', 'Keep the candidate that matches the remainders modulo 5, 7, and 11.'],
  ]),
  medium('trusted-manifest', 'Trusted Manifest', 'Several manifests claim to be official. Reconstruct the bundle identified by authentic manifests.', [
    ['Verify exact bytes', 'Check the signature against the pinned key before reading each fragment digest.'],
  ]),
  medium('sealed-route', 'Sealed Route', 'The route manifest arrived in an encrypted envelope. Use your recovery kit and the relay register to open it.', [
    ['Reconstruct the AAD', 'The separator between the route ID and sequence number is authenticated as well.'],
  ]),
  medium('branch-to-root', 'Branch to Root', 'The archive retained the original records and a trusted root. Build the proof that places the disputed record in the archive.', [
    ['Follow the leaf', 'At each level, identify the sibling and its side before hashing the pair.'],
  ]),
  medium('dispatch-key', 'Dispatch Key', 'The key kit contains master material and several labels. Recover the key for the correct dispatch.', [
    ['Respect key purposes', 'Derive both keys and begin by verifying the bundle index.'],
  ]),
  medium('threshold-archive', 'Threshold Archive', 'Five custodians hold shares of the dispatch. Your recovery authorization requires any three distinct shares.', [
    ['Evaluate at zero', 'Interpolate each column modulo 257 at x = 0 to recover the original byte.'],
  ]),
  medium('envelope-locker', 'Envelope Locker', 'The archive encrypted a message for your training identity. Use the issued keyring to open the envelope.', [
    ['Match the recipient', 'The fingerprint is calculated over the public key’s SPKI DER bytes.'],
  ]),
  hard('dual-control-recovery', 'Dual-Control Recovery', 'A backup requires approval from two custodians. Recover the key using records from the correct recovery window.', [
    ['Validate the records', 'Match the ticket to the signed inventory and group the verified shares by recovery set.'],
  ]),
  hard('the-rotating-signer', 'The Rotating Signer', 'Several key rotations took place before the incident. Recover the evidence authorized by the release policy.', [
    ['Apply the whole policy', 'Check namespace, epoch range, and revocation before accepting a candidate signature.'],
  ]),
  hard('out-of-order-backup', 'Out-of-Order Backup', 'A backup arrived in shuffled pieces with unrelated chunks mixed in. Rebuild the correct version.', [
    ['Check the manifest', 'A valid older chunk can still have the wrong plaintext digest for its index.'],
  ]),
  hard('the-evidence-ledger', 'The Evidence Ledger', 'Verify that the older archive is a prefix of the new archive, then prove that the target receipt appears in the new record.', [
    ['Verify both relationships', 'Consistency connects the two checkpoints. Inclusion connects the target receipt to the newer checkpoint.'],
  ]),
  challenge(ChallengeDifficulty.HARD, 347, 'roasters-receipts', 'Roaster’s Receipts',
    'A roaster’s archive holds several plausible copies of each receipt. Reconstruct the authenticated chain to open the dispatch.', [
      ['Check the chain as well as the tag', 'An authentic receipt can belong to a different chain. Follow the predecessor from the trusted opening digest.'],
    ]),
  hard('gallery-release', 'Gallery Release',
    'Two departments approved a gallery opening. Rebuild the approved version from the signed records and downloaded assets.', [
      ['Check both approvals', 'Verify the same manifest bytes with both pinned keys before matching an asset.'],
    ]),
  hard('blend-audit', 'Blend Audit',
    'Three candidate batches reached the auditor. Find the batch committed to by the signed inventory and prove that two records belong to it.', [
      ['Authenticate the checkpoint', 'Compare the computed batch root with the signed root before building either proof.'],
    ]),
  medium('parity-vault', 'Parity Vault', 'An archive has one damaged shard and an intact parity record. Verify the recovery inventory and restore the encrypted backup.', [
    ['Identify one erasure', 'Use the signed shard digests to identify which shard needs reconstruction.'],
  ]),
  hard('domain-junction', 'Domain Junction', 'A relay mixed records from different sessions and directions. Recover the authorized transcript and unlock the final dispatch.', [
    ['Bind records to their context', 'A valid tag only proves the authenticated bytes and key agree. Check the session, role, and position as well.'],
  ]),
  hard('clockwork-capsules', 'Clockwork Capsules', 'A verified schedule holds the combination for three linked mathematical capsules. Open each capsule in sequence.', [
    ['Keep the prescribed width', 'Serialize each residue as an unsigned 16-byte big-endian value, including leading zeroes.'],
  ]),
  hard('witness-quorum', 'Witness Quorum', 'A cluster of observers reported competing snapshots. Establish which checkpoint has enough authorized witnesses, then prove the requested receipt.', [
    ['Count unique witnesses', 'Repeated signatures from the same witness contribute one vote for that checkpoint body.'],
  ]),
];

export const cryptographyChallengeSlugs = challenges.map(({ slug }) => slug);

const legacyChallenges = [
  {
    oldSlug: 'aica-roaster-receipts',
    slug: 'roasters-receipts',
    title: 'Roaster’s Receipts',
    oldGuide: 'crypto-aica-authenticated-hash-chains',
    guide: 'crypto-authenticated-hash-chains',
  },
  {
    oldSlug: 'aica-gallery-release',
    slug: 'gallery-release',
    title: 'Gallery Release',
    oldGuide: 'crypto-aica-independent-release-approvals',
    guide: 'crypto-independent-release-approvals',
  },
  {
    oldSlug: 'aica-blend-audit',
    slug: 'blend-audit',
    title: 'Blend Audit',
    oldGuide: 'crypto-aica-batch-membership-evidence',
    guide: 'crypto-batch-membership-evidence',
  },
];

export async function renameLegacyCryptographyChallenges(prisma: PrismaClient) {
  // Keep the original IDs so the rename preserves solves, instances, and reading progress.
  await prisma.$transaction(async (tx) => {
    for (const { oldSlug, slug, title, oldGuide, guide } of legacyChallenges) {
      const previous = await tx.challenge.findUnique({ where: { slug: oldSlug }, select: { id: true } });
      if (!previous) continue;
      await tx.challenge.update({
        where: { id: previous.id },
        data: { slug, title, objectives: 'Recover and submit the WEBSEC{...} flag.' },
      });
      await tx.knowledgeLesson.updateMany({
        where: { challengeId: previous.id, slug: oldGuide },
        data: { slug: guide },
      });
    }
  });
}

export async function seedCryptographyChallenges(prisma: PrismaClient) {
  await renameLegacyCryptographyChallenges(prisma);
  const savedCategory = await prisma.category.upsert({
    where: { slug: category.slug },
    update: { name: category.name, description: category.description },
    create: category,
  });

  for (const { hints, slug, ...challenge } of challenges) {
    const data = {
      ...challenge,
      instructions: 'Launch your instance and use the archive materials to recover your flag. Complete the evidence checkpoint if the archive asks for one, then submit the flag here.',
      objectives: 'Recover and submit the WEBSEC{...} flag.',
      categoryId: savedCategory.id,
    };
    const { id } = await prisma.challenge.upsert({
      where: { slug },
      update: data,
      create: { slug, ...data, status: ChallengeStatus.PUBLISHED },
      select: { id: true },
    });

    for (let index = 0; index < hints.length; index++) {
      const [title, content] = hints[index];
      const order = index + 1;
      await prisma.hint.upsert({
        where: { challengeId_order: { challengeId: id, order } },
        update: { title, content, costPoints: 0 },
        create: { challengeId: id, order, title, content, costPoints: 0 },
      });
    }
  }
  return seedCryptographyKnowledge(prisma);
}

if (require.main === module) {
  const prisma = new PrismaClient();
  seedCryptographyChallenges(prisma)
    .then((lessonCount) => console.log(`Seeded ${challenges.length} cryptography challenges and ${lessonCount} concept guides.`))
    .catch((error) => {
      console.error('Cryptography seed failed:', error);
      process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
}
