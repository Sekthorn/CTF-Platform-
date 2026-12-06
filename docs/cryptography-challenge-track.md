# WebSec CTF Cryptography Competition Track

This is the **organizer specification** for 20 Jeopardy-style CTF challenges in a single **Cryptography** category. Each scored challenge awards points once for the correct flag. Beginner challenges serve as entry points. The upper tiers require players to reconstruct data, evaluate competing evidence, and combine cryptographic operations.

The scores and target solve times are proposed calibration targets. The instance timers follow the platform's lab settings. [Lab duration settings](../backend/src/modules/labs/labs.service.ts#L23)

| Tier | Challenges | Points each | Target unhinted solve | Instance timer |
| --- | ---: | ---: | ---: | ---: |
| Beginner | 4 | 50 | 2–8 minutes | 20 minutes |
| Easy | 6 | 100 | 8–18 minutes | 30 minutes |
| Medium | 6 | 250 | 15–35 minutes | 45 minutes |
| Hard | 4 | 500 | 30–55 minutes | 60 minutes |
| **Total** | **20** | **4,300 available** | | |

## Implementation status

The original 20 challenges and the seven listed in the competition extension are implemented. From the repository root, run `npm run seed:crypto --prefix backend` to add or update the catalog, free hints, and concept guides. This targeted seed preserves existing player progress. Open **Challenges**, choose **Cryptography**, and launch an instance. The backend requires its configured `JWT_SECRET` to issue player-specific flags. For evidence challenges, the instance checker releases the flag after receiving the complete evidence.

The **Security Knowledge & Defense Library** has a **Cryptography** filter and one concept guide for each challenge. Signed-in players can read and complete the guides before solving a challenge. Competition solutions and sample checkpoint answers remain in **Cryptography Admin**.

## Competition extension

All seven challenges have separate library guides and use player-specific WebSec flags.

| Challenge | Tier | Points | Main task |
| --- | --- | ---: | --- |
| Roaster’s Receipts | Hard | 347 | Verify a receipt chain and derive a content key |
| Gallery Release | Hard | 500 | Check two independent approvals and reconstruct approved assets |
| Blend Audit | Hard | 500 | Authenticate a checkpoint and build two Merkle inclusion proofs |
| Parity Vault | Medium | 250 | Recover a damaged encrypted shard using parity and trusted digests |
| Domain Junction | Hard | 500 | Verify the session transcript and derive its envelope key |
| Clockwork Capsules | Hard | 500 | Open three linked capsules using a signed arithmetic schedule |
| Witness Quorum | Hard | 500 | Validate distinct witness signatures and build a receipt proof |

**Cryptography Admin** lists all cryptography records, including drafts. Organizers can review each brief, its hints, its solve count, a generated sample archive, and the intended solution. The sample flag and answer belong to that preview. They cannot score on a player account. The organizer API requires the administrator role.

The event scoring window, scheduled hints, tiebreaker, and post-event lesson release described below are competition requirements for a later implementation pass. The reference tests exercise all 20 challenges across ten generated variants each. Blind playtesting and event operations still need organizer sign-off.

## Competition format

- Publish the title, category, value, player brief, permitted artifacts, and the flag format shown by the workspace. Keep the build notes, expected answers, walkthroughs, and linked solutions in the organizer package until the event ends. [CTFd challenge setup](https://docs.ctfd.io/tutorials/challenges/creating-challenges/) · [ctfcli challenge manifest](https://github.com/CTFd/ctfcli/blob/master/ctfcli/spec/challenge-example.yml)
- Run the track as an individual competition with fixed values and one scored solve per account and challenge. Publish the scoring window and tiebreaker before kickoff. A proposed tiebreaker is the earliest server-recorded final scoring solve among equal totals. WebSec's current leaderboard orders equal totals by account creation time, so implement and verify the event tiebreak before advertising it. [WebSec leaderboard ordering](../backend/src/modules/leaderboard/leaderboard.service.ts#L53) · [CTFd scoring and tie breaks](https://docs.ctfd.io/docs/scoring/overview/#tie-breaks)
- Use scheduled, free hints during the first event so every contestant sees the same clue at the same time. Publish any rule for tools, collaboration, and sharing alongside the event schedule.
- Give players clues about the operation, source data, or required evidence. For a published binary format, document the byte layout and parameter encoding precisely. Treat the cryptographic reasoning as the challenge and use the playtest to catch ambiguity in the file format.

## Beginner

### 1. Hex Telegram

**Slug** `hex-telegram`

**Player brief.** “The relay lost its text display. The maintenance printer still works, and its export contains only 0–9 and A–F. Recover the original telegram.”

**Build and solution.** Give the player `telegram.txt` with the flag bytes encoded in uppercase hex. The relay note says the printer emits two marks per byte and keeps leading zeroes. This gives players enough evidence to identify Base16 and decode the exact flag. The linked lesson explains the mapping after the event. [RFC 4648, Base16](https://www.rfc-editor.org/rfc/rfc4648.html#section-8)

**Hints.**

1. Read the file in pairs.
2. Each pair represents one byte.
3. `57 45 42` reads `WEB` in ASCII.

### 2. Base64 Postcard

**Slug** `base64-postcard`

**Player brief.** “The mail gateway packed an attachment into a line of text. Unpack it and retrieve the postcard.”

**Build and solution.** Give the player `postcard.log` and `gateway-note.txt`. Split one standard Base64 payload into numbered lines and shuffle the lines in the log. The note says that the gateway split the attachment after encoding it. Players sort the lines, concatenate the payload, and decode it as a small UTF-8 JSON document with `sender`, `message`, and `flag` fields. [RFC 4648, Base64](https://www.rfc-editor.org/rfc/rfc4648.html#section-4)

**Hints.**

1. The line numbers preserve the original order.
2. Join the data after the line labels and decode the attachment as standard Base64.
3. Read the `flag` field in the resulting JSON.

### 3. Clockwork Dispatch

**Slug** `clockwork-dispatch`

**Player brief.** “An old dispatch terminal rotated its alphabet. The maintenance log captured one test pair. Use it to read the dispatch.”

**Build and solution.** Give the player `dispatch.txt`, a printed alphabet strip, and a maintenance log with the input `TEST` and recorded output `ALZA`. Shift ASCII letters forward by seven, preserving case, punctuation, and digits. Players infer the shift from the pair, then reverse it. Test uppercase and lowercase wraparound before publishing. [Colorado State University cryptography lesson](https://mathematics.colostate.edu/wp-content/uploads/sites/15/2020/03/cryptolessonplan.pdf)

**Hints.**

1. Compare each input letter in the test pair with its recorded output.
2. Move backward seven letters.
3. Keep braces, underscores, and digits as written.

### 4. Fingerprint Match

**Slug** `fingerprint-match`

**Player brief.** “An incident report arrived in numbered fragments. Recover the authentic version using the archive's list of fingerprints.”

**Build and solution.** Provide eight numbered report fragments with three visually similar versions per number in a JSON bundle of Base64 report bodies. Publish a trusted SHA-256 digest for each number. Each authentic fragment carries part of the flag alongside the report text. Give each decoy a different, equally plausible flag fragment, and vary the report text or line endings in some decoys. Players hash the decoded report bytes, select a match for each digest, and join the flag parts in numerical order. The archive supplies the record format and ordering rule. [NIST Secure Hash Standard](https://csrc.nist.gov/files/pubs/fips/180-4/final/docs/fips180-4.pdf)

**Hints.**

1. Compare fingerprints within each fragment number.
2. Use SHA-256 on the files.
3. Save the downloads as-is and hash them before opening and resaving.

## Easy

### 5. The Split Dispatch

**Slug** `the-split-dispatch`

**Player brief.** “A relay divided its final dispatch between two archives. Reconstruct it from the two files.”

**Build and solution.** Generate random bytes the same length as the player's flag for `dispatch-a.hex`. XOR those bytes with the flag bytes to create `dispatch-b.hex`. Both files use Base16. Players decode the files, align their bytes, XOR the pairs, and read the resulting flag. Preserve the same file pair for the life of the instance.

**Hints.**

1. Decode both files and compare their byte counts.
2. XOR matching byte positions. `1B XOR 4C` gives `57`, the ASCII byte for `W`.

### 6. Keyword Dispatch

**Slug** `keyword-dispatch`

**Player brief.** “A desk operator used a repeating keyword to shift a dispatch. The five lines of the handover note are written in the order they were filed.”

**Build and solution.** Give players `ciphertext.txt` and a handover note whose five line initials spell `RELAY`. Add the clue “Start with the first character of each entry.” Use a Vigenère cipher with `A = 0`. Advance the key only on ASCII letters, preserve case, and copy digits, braces, and underscores unchanged. Players extract the keyword, repeat it, and subtract its letter shifts. Publish the key advancement rule in the note. [Colorado State University cryptography lesson](https://mathematics.colostate.edu/wp-content/uploads/sites/15/2020/03/cryptolessonplan.pdf)

**Hints.**

1. Read the five line initials and repeat that word across the letters.
2. Each key letter gives a shift, with `A` equal to zero.

### 7. Rail Yard

**Slug** `rail-yard`

**Player brief.** “The dispatch was written in a zigzag across three rails. The archive recorded each rail as a separate line.”

**Build and solution.** Provide `rails.txt` with three clearly labeled rows. Generate them by writing the flag characters across rails in the repeating sequence `1, 2, 3, 2`, including punctuation. Players read the next available character from the correct rail as they follow the zigzag back through the message. Use a short unrelated word as an illustrated example on the archive page.

**Hints.**

1. The letters were moved between positions.
2. Start on rail 1 and follow `1, 2, 3, 2` until the rails are empty.

### 8. Grid Courier

**Slug** `grid-courier`

**Player brief.** “A courier left a chain of coordinate pairs and a laminated lookup grid. Read the coordinates to recover the dispatch.”

**Build and solution.** Provide a fixed, numbered `6×6` grid containing `A–Z` and `0–9`, plus `coordinates.txt`. Convert the flag bytes to uppercase hex, then encode each hex character as a row and column pair from the grid. Players translate coordinates back to hex and decode the resulting bytes. Label row and column order clearly.

**Hints.**

1. Each pair points to one cell.
2. The recovered letters and digits form a hex string.

### 9. Keyed Receipt

**Slug** `keyed-receipt`

**Player brief.** “A batch mixes recorded receipts with altered copies. Recover the exact list of authentic receipts.”

**Build and solution.** Provide a shuffled batch of 64 receipts with tags and a per-instance training key. Give each receipt a unique numeric ID. Produce 32 valid HMAC-SHA256 tags over the exact receipt file bytes and make the rest fail by changing bytes or assigning a tag from a different receipt. Players verify each receipt and submit the complete sorted set of authentic IDs. Validate the full set in one request and return the flag on a match. Public filenames and metadata use the same scheme across all records. [RFC 2104, HMAC](https://www.rfc-editor.org/rfc/rfc2104.html)

**Hints.**

1. Use the supplied key with HMAC-SHA256.
2. Compute the tag over each receipt file's bytes and compare it with its sidecar. Keep every matching ID.

### 10. Remainder Relay

**Slug** `remainder-relay`

**Player brief.** “Three counters recorded only the remainders of each dispatch byte. Reconstruct the original bytes from their readings.”

**Build and solution.** Provide a CSV with one row per byte and columns for the remainders modulo `5`, `7`, and `11`. Each row has a unique matching value in the byte range because the product of those pairwise coprime moduli is `385`. Players can test the byte range for each row or use the Chinese Remainder Theorem. Include an unrelated warm-up row with a known answer. [Chinese Remainder Theorem](https://math.libretexts.org/Bookshelves/Combinatorics_and_Discrete_Mathematics/Yet_Another_Introductory_Number_Theory_Textbook_-_Cryptology_Emphasis_%28Poritz%29/02%3A_Congruences/2.03%3A_The_Chinese_Remainder_Theorem)

**Hints.**

1. An original byte is between `0` and `255`.
2. Keep the candidate that matches all three remainders in a row.

## Medium

### 11. Trusted Manifest

**Slug** `trusted-manifest`

**Player brief.** “Several archive manifests claim to be official. Verify which one came from the trusted signer.”

**Build and solution.** Pin the Ed25519 public key on the archive page. Provide 16 numbered groups of three candidate manifests with detached signatures. In each group one verifies with the pinned key, one has a changed field, and one is signed by an unrelated training key. Each candidate identifies a plausible fragment by its file digest. Players verify the manifests, resolve the authentic digests to files, concatenate their original bytes in group order, and submit the SHA-256 digest of the result. The checkpoint keeps the expected digest private and releases the flag after a match. [RFC 8032, Ed25519](https://www.rfc-editor.org/rfc/rfc8032.html)

**Hint.** Read each manifest as raw bytes. Reformatting the JSON changes the bytes covered by the signature.

### 12. Sealed Route

**Slug** `sealed-route`

**Player brief.** “The route manifest arrived in an encrypted envelope. Open it using the key issued with your recovery kit.”

**Build and solution.** Provide `route.bin`, a 32-byte training key, a detached 16-byte tag, and a relay register listing routes and sequence numbers. Include the intended route and sequence in the dispatch notice. Document a 12-byte nonce and define the additional authenticated data (AAD) as the UTF-8 route ID, one ASCII colon, and the decimal sequence number without padding or a trailing newline. Players cross-check the records, reconstruct the AAD, and decrypt with AES-256-GCM to recover the flag. Provide a separate example for the byte format. [NIST SP 800-38D, GCM](https://doi.org/10.6028/NIST.SP.800-38D)

**Hint.** Use both the route ID and sequence number to reconstruct the AAD. The separator is part of the authenticated bytes.

### 13. Branch to Root

**Slug** `branch-to-root`

**Player brief.** “The archive retained the original records and a trusted root. Build the compact proof that places the disputed record in the archive.”

**Build and solution.** Provide eight canonical record files, their fixed leaf order, the disputed record's index, and a trusted SHA-256 Merkle root. Give the player a public three-record example. Use the RFC's separate leaf and internal-node hash prefixes. Players reconstruct the tree and submit the ordered sibling hashes from the disputed leaf to the root. The checkpoint independently verifies the proof against the pinned root and the specified index. [RFC 9162, Merkle tree proofs](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1)

**Hint.** At each level, identify whether the sibling goes on the left or right before hashing the pair.

### 14. Dispatch Key

**Slug** `dispatch-key`

**Player brief.** “The key kit contains master material and several use labels. Derive the archive-opening key for this dispatch.”

**Build and solution.** Provide high-entropy training key material, a salt, a file of two purpose labels, and two candidate bundle indexes with HMAC tags. Use HKDF-SHA256 with the documented label bytes to derive one 32-byte index-authentication key and one 32-byte AES-256-GCM key. Players verify the correct index with the first key, read the associated nonce, tag, and AAD from it, then decrypt the matching bundle with the second key. Include a public sample vector using unrelated inputs. [RFC 5869, HKDF](https://www.rfc-editor.org/rfc/rfc5869.html)

**Hint.** The two `info` labels derive different keys. Start by verifying the bundle index.

### 15. Threshold Archive

**Slug** `threshold-archive`

**Player brief.** “Five custodians hold shares of the dispatch. Your recovery authorization requires any three distinct shares.”

**Build and solution.** Generate five shares with a 3-of-5 Shamir scheme. For a classroom format, use a fresh quadratic polynomial modulo `257` per flag byte, with that byte as the constant term. Publish each share's index and field values as integers so the value `256` is preserved. Players interpolate at `x = 0` using three distinct shares and assemble the recovered bytes. [Adi Shamir, *How to Share a Secret*](https://dspace.mit.edu/entities/publication/91c51bfc-5678-409c-80c5-44ce8fcdbadf)

**Hint.** Recover the constant term of the polynomial for each byte by evaluating the interpolation at zero.

### 16. Envelope Locker

**Slug** `envelope-locker`

**Player brief.** “The archive encrypted a message for your training identity. Use the issued recipient key to open the envelope.”

**Build and solution.** Provide `wrapped-key.bin`, `envelope.bin`, a recipient descriptor, and a small PKCS#8 PEM training keyring. Identify the recipient by the SHA-256 fingerprint of its DER-encoded public key in SubjectPublicKeyInfo format. Players locate the corresponding private key, unwrap the 32-byte content key with RSA-OAEP using SHA-256, MGF1 with SHA-256, and an empty label, then decrypt the AES-GCM envelope with its documented nonce, tag, and AAD. Generate the training keys independently of platform keys. [RFC 8017, RSAES-OAEP](https://www.rfc-editor.org/rfc/rfc8017.html#section-7.1)

**Hint.** Compare fingerprints of public-key DER bytes before unwrapping the content key.

## Hard

### 17. Dual-Control Recovery

**Slug** `dual-control-recovery`

**Player brief.** “A backup requires approval from two custodians. Recover the key using records from the same recovery window.”

**Build and solution.** Provide a pinned verification key, a signed recovery inventory, six share records, and multiple encrypted backup revisions. The inventory pins the expected digest of each share file and links recovery-set IDs to revisions. An incident ticket supplies the target date and archive ID. Players verify the inventory signature, use the ticket to identify the revision, confirm two distinct shares belong to its recovery set and match inventory digests, reconstruct the 32-byte AES key with the documented 2-of-3 scheme, and decrypt the correct backup. Include an outdated set and a damaged share that the inventory can identify. [Shamir secret sharing](https://dspace.mit.edu/entities/publication/91c51bfc-5678-409c-80c5-44ce8fcdbadf) · [NIST GCM specification](https://doi.org/10.6028/NIST.SP.800-38D)

**Hint.** Group shares by recovery-set ID before reconstructing the key.

### 18. The Rotating Signer

**Slug** `the-rotating-signer`

**Player brief.** “Several key rotations took place before the incident. Determine which key the archive policy authorized for this release.”

**Build and solution.** Pin a root Ed25519 key. Supply root-signed delegation records with each key's allowed archive namespace and epoch range, plus a root-signed release record identifying the target namespace and epoch. Provide a signed revocation list with an effective epoch and define the boundary rule in the policy. Include candidate manifests with valid signatures from expired, revoked, and out-of-scope keys. Players validate the root signatures, apply the release policy, then verify the candidate manifests. The authorized manifests specify the ordered byte ranges of an evidence file. The checkpoint accepts the SHA-256 digest of the reconstructed bytes and releases the flag. [RFC 8032, Ed25519](https://www.rfc-editor.org/rfc/rfc8032.html)

**Hint.** A signature can verify under a key that is outside the policy. Check scope, epoch, and revocation before accepting a manifest.

### 19. Out-of-Order Backup

**Slug** `out-of-order-backup`

**Player brief.** “A backup arrived in shuffled pieces, with unrelated chunks mixed into the recovery bundle. Rebuild the correct archive.”

**Build and solution.** Provide a trusted manifest, an issued training key, and eight AES-GCM chunks. Four belong to the target revision. Include at least one authentic chunk from a previous revision with the same sequence index, plus a truncated or damaged chunk. Use a unique nonce for every encryption under the key and define the exact AAD encoding for archive ID and sequence index. After decryption, players compare each candidate's plaintext SHA-256 digest against the target manifest to distinguish authentic older chunks from the required ones. They concatenate the four matching chunks in index order to recover the flag. [NIST SP 800-38D, GCM](https://doi.org/10.6028/NIST.SP.800-38D)

**Hint.** An older chunk can pass authentication. Check the manifest's plaintext digest for each index before assembling the backup.

### 20. The Evidence Ledger

**Slug** `the-evidence-ledger`

**Player brief.** “Verify that an older archive is a prefix of the new archive and that the target receipt appears in the new record.”

**Build and solution.** Provide a pinned signing key, a known-good checkpoint at tree size **5**, and two signed candidate checkpoints at size **9**. One candidate extends the trusted archive. The other covers a snapshot with a changed record inside the first five entries. Supply candidate consistency proofs and the raw records for each snapshot. Players verify the signatures and consistency proofs, then construct the inclusion proof for a specified receipt under the consistent root. The checker requires the candidate checkpoint and both proofs, and verifies the signature, tree sizes, and receipt index before releasing the flag. [RFC 9162, inclusion and consistency proofs](https://www.rfc-editor.org/rfc/rfc9162.html#section-2.1)

**Hint.** The consistency proof connects the two checkpoints. The inclusion proof connects one receipt to the newer checkpoint.

## Shared build standard

- **Launch and lifecycle.** Start when the player clicks **Launch Challenge**. Display one instance URL, a copy button, the countdown, **Extend +15 min**, and **Stop instance**. Refresh and extension preserve the artifact set. Stop and expiry close access to instance downloads and checkpoints. Allow already recovered flags to be submitted until the event ends. The server enforces the event scoring window even when an instance timer extends past it.
- **Flags and checkpoints.** WebSec flags are generated for the scoring identity and challenge. Checkpoint puzzles validate the complete evidence required by the specification and release the challenge flag through the instance. Return a single pass or fail result and apply an evenly enforced, documented request limit. Award points through the flag submission flow. [Submission service](../backend/src/modules/submissions/submissions.service.ts#L103)
- **Artifact consistency.** Pin the challenge revision and keep generation inputs privately reproducible for support and playtesting. Give each contestant the same number of files, comparable clue strength, and equivalent work. Document case, whitespace, byte order, and parameter encoding wherever they affect the solve. Use standard tools and libraries for the reference solvers.
- **Author package.** For each challenge, prepare a manifest with the slug, difficulty, score, public brief, filenames, hints, author, and revision. Keep the generator, reference solver, expected result, representative fixture, health check, and post-event write-up in the organizer package. Put only player materials in the published bundle. [ctfcli packaging example](https://github.com/CTFd/ctfcli/blob/master/ctfcli/spec/challenge-example.yml)
- **Hints and lessons.** Use the listed hints in order, with timestamps in the event plan. Publish walkthroughs and linked lessons after scoring closes. If a later event charges points for hints, require server-side unlock tracking and verify that each cost is applied once. The current workspace reveals hints in local UI state. [Difficulty guidelines](../.agents/skills/ctf-challenge-architect/references/challenge-difficulty-guidelines.md) · [Challenge workspace](../frontend/src/pages/ChallengeWorkspacePage.tsx#L134)

## Competition release checklist

These are acceptance tests for the implementation. Record the outcomes before publishing a challenge.

| Check | Pass condition |
| --- | --- |
| Clean-room solves | Two testers who have only player materials and the stated tool access can solve each challenge. Record unhinted solve times and any ambiguous clues. Recalibrate the tier or points when results miss the target band. |
| Instance parity | Run the reference solver against at least 10 generated instances per challenge. Every instance yields its expected flag with the same number of steps. Include edge cases such as leading zeroes, line endings, repeated indices, and shuffled input order. |
| Intended result | Checkers accept equivalent valid encodings when permitted by the statement. Decoys, incomplete evidence, and wrong-account flags fail. For authentication puzzles, changing authenticated data causes verification to fail. |
| Shortcut review | Review downloadable files, rendered markup, metadata, source maps, public documentation, and API responses from a contestant account. Remove leaked flags, solution files, and metadata that identifies a valid candidate by accident. Prefer clues that make the intended method quicker than guessing. |
| Scoring integrity | Concurrent duplicate submissions score once. The scoreboard and exported results agree on points and ties. Test event opening, event closing, and submissions made after a lab has expired. |
| Session and recovery | Test launch, refresh, extension, stop, expiry, and a fresh launch. Provide an organizer procedure for restoring service, posting corrections to all contestants, and handling a broken challenge consistently. |

## Build order

Start with **Hex Telegram**, **The Split Dispatch**, **Trusted Manifest**, and **Out-of-Order Backup**. Those four cover downloadable artifacts, per-player generation, verification checkpoints, and multi-file recovery.
