# WebSec CTF Cryptography Solve Guide

This offline practice guide covers all 27 Cryptography challenges on WebSec CTF. Each walkthrough identifies the input files, the computation, and what to submit. The same method works on a fresh archive even when its data changes.

## Working with an archive

1. Open the challenge, select **Launch instance**, and open its URL. Download every required file from **Relay Archive** into a folder named after the challenge slug, such as `sealed-route`.
2. Work from that folder. Keep each run's files together. If the instance expires or you restart it, use the new run's files for its checkpoint.
3. For a **Direct flag**, submit the complete `WEBSEC{...}` string in the challenge workspace. Preserve case, punctuation, and braces.
4. For an **Evidence checkpoint**, enter the specified digest, list, or JSON in the archive's **Evidence checkpoint** form and select **Check evidence**. Copy the returned `WEBSEC{...}` flag into the challenge workspace and select **Submit Flag**.

Python 3 handles the text, byte, CSV, and interpolation exercises with its standard library. Node.js handles Ed25519, HMAC, HKDF, AES-GCM, and the Merkle exercises with its built-in `node:crypto` module. [Offline helpers](#offline-helpers) includes reusable Node.js code and local smoke tests. Save this guide and practice with the tools permitted for your round.

### Challenge index

| # | Challenge | Difficulty | Result |
| --- | --- | --- | --- |
| 1 | [Hex Telegram](#1-hex-telegram) | Beginner | Direct flag |
| 2 | [Base64 Postcard](#2-base64-postcard) | Beginner | Direct flag |
| 3 | [Clockwork Dispatch](#3-clockwork-dispatch) | Beginner | Direct flag |
| 4 | [Fingerprint Match](#4-fingerprint-match) | Beginner | Direct flag |
| 5 | [The Split Dispatch](#5-the-split-dispatch) | Easy | Direct flag |
| 6 | [Keyword Dispatch](#6-keyword-dispatch) | Easy | Direct flag |
| 7 | [Rail Yard](#7-rail-yard) | Easy | Direct flag |
| 8 | [Grid Courier](#8-grid-courier) | Easy | Direct flag |
| 9 | [Keyed Receipt](#9-keyed-receipt) | Easy | Checkpoint · comma-separated IDs |
| 10 | [Remainder Relay](#10-remainder-relay) | Easy | Direct flag |
| 11 | [Trusted Manifest](#11-trusted-manifest) | Medium | Checkpoint · SHA-256 hex |
| 12 | [Sealed Route](#12-sealed-route) | Medium | Direct flag |
| 13 | [Branch to Root](#13-branch-to-root) | Medium | Checkpoint · comma-separated hashes |
| 14 | [Dispatch Key](#14-dispatch-key) | Medium | Direct flag |
| 15 | [Threshold Archive](#15-threshold-archive) | Medium | Direct flag |
| 16 | [Envelope Locker](#16-envelope-locker) | Medium | Direct flag |
| 17 | [Dual-Control Recovery](#17-dual-control-recovery) | Hard | Direct flag |
| 18 | [The Rotating Signer](#18-the-rotating-signer) | Hard | Checkpoint · SHA-256 hex |
| 19 | [Out-of-Order Backup](#19-out-of-order-backup) | Hard | Direct flag |
| 20 | [The Evidence Ledger](#20-the-evidence-ledger) | Hard | Checkpoint · JSON |
| 21 | [Roaster’s Receipts](#21-roasters-receipts) | Hard | Direct flag |
| 22 | [Gallery Release](#22-gallery-release) | Hard | Checkpoint · SHA-256 hex |
| 23 | [Blend Audit](#23-blend-audit) | Hard | Checkpoint · SHA-256 hex |
| 24 | [Parity Vault](#24-parity-vault) | Medium | Direct flag |
| 25 | [Domain Junction](#25-domain-junction) | Hard | Direct flag |
| 26 | [Clockwork Capsules](#26-clockwork-capsules) | Hard | Direct flag |
| 27 | [Witness Quorum](#27-witness-quorum) | Hard | Checkpoint · SHA-256 hex |

## 1. Hex Telegram

**Files** · `telegram.txt`  
**Tools** · Python `bytes.fromhex()` and ASCII decoding.

1. Read the file as text. Each pair of hexadecimal characters encodes one byte, including pairs with a leading zero.
2. Decode the hex into bytes, then interpret the result as ASCII. The first bytes `57 45 42` decode to `WEB`.

~~~python
from pathlib import Path

print(bytes.fromhex(Path("telegram.txt").read_text()).decode("ascii"))
~~~

**Submit** · The complete decoded flag.

## 2. Base64 Postcard

**Files** · `postcard.log`  
**Tools** · Python `base64`, `json`, and numeric sorting.

1. Split each line at its first colon into the sequence number and payload. Convert the number to an integer so line 10 follows line 9.
2. Sort by sequence number and concatenate the payloads in that order. The split happened after encoding, so join the fragments before decoding.
3. Decode standard Base64, parse the UTF-8 JSON, and extract its `flag` field. Keep any `=` padding in the payload.

~~~python
import base64
import json
from pathlib import Path

rows = [line.split(":", 1) for line in Path("postcard.log").read_text().splitlines()]
payload = "".join(part for _, part in sorted(rows, key=lambda row: int(row[0])))
print(json.loads(base64.b64decode(payload, validate=True))["flag"])
~~~

**Submit** · The value of `flag`.

## 3. Clockwork Dispatch

**Files** · `maintenance.txt`, `dispatch.txt`  
**Tools** · Python `ord()`, `chr()`, and arithmetic modulo 26.

1. Read the known pair `TEST → ALZA`. With `A = 0`, the shift from `T` to `A` is `(0 - 19) % 26 = 7`. Each letter in the pair confirms the same shift.
2. For each ciphertext letter compute `(letter_index - 7) % 26`. Convert back into the same case.
3. Copy digits, braces, and underscores unchanged. Remove the final file line ending. Test the rule on `ALZA` first and confirm that it produces `TEST`.

**Submit** · The recovered flag from `dispatch.txt`.

## 4. Fingerprint Match

**Files** · `trusted.json`, `reports.json`  
**Tools** · Python `base64`, `json`, and `hashlib.sha256()`.

1. Sort the report groups by their numeric `group` field. For group `g`, read the expected digest from `trusted.digests[g - 1]`.
2. Decode each entry in that group's `reports` array from Base64 into bytes. Compute the SHA-256 hex digest of those bytes, including the final line ending. Exactly one digest should match.
3. Parse only the selected body as JSON and take its `part` string. Keep leading zeroes in each part.
4. Concatenate the eight parts in group order and substitute the result for `<joined parts>` in `flagTemplate`. Leave the surrounding template intact.

**Check** · A report with `LF` and one with `CRLF` have different hashes. Parsing and writing JSON again can also change the bytes.  
**Submit** · The filled-in flag template.

## 5. The Split Dispatch

**Files** · `dispatch-a.hex`, `dispatch-b.hex`  
**Tools** · Python `bytes.fromhex()` and bytewise XOR.

1. Decode both hex files and check that their byte counts match.
2. XOR the two bytes at each position. The same pad used twice cancels out, since `pad ^ (message ^ pad) = message`.
3. Convert the resulting bytes to ASCII. For example, `0x1B ^ 0x4C = 0x57`, which is `W`.

~~~python
from pathlib import Path

a = bytes.fromhex(Path("dispatch-a.hex").read_text())
b = bytes.fromhex(Path("dispatch-b.hex").read_text())
assert len(a) == len(b)
print(bytes(x ^ y for x, y in zip(a, b)).decode("ascii"))
~~~

**Submit** · The reconstructed flag.

## 6. Keyword Dispatch

**Files** · `handover.txt`, `ciphertext.txt`  
**Tools** · Python `itertools.cycle()`, `ord()`, and `chr()`.

1. Take the first character of each handover line in filing order. The keyword is `RELAY`.
2. Convert the keyword into zero-based alphabet shifts `[17, 4, 11, 0, 24]`. Cycle these shifts while scanning the ciphertext left to right.
3. For an ASCII letter, consume one shift and compute `(cipher_index - shift) % 26`, using the original case. Copy each nonletter without advancing the keyword.
4. Decode the whole dispatch. A correct prefix with incorrect later characters often means the key advanced over a brace, digit, or underscore.

**Submit** · The decoded flag, preserving its original case.

## 7. Rail Yard

**Files** · `rails.txt`  
**Tools** · Python `collections.deque` or per-row read pointers.

1. Read the text after each `1:`, `2:`, and `3:` label into a separate queue. Count the combined payload characters.
2. Visit rails in the cycle `1, 2, 3, 2`. Remove the leftmost character from the visited queue and append it to the result.
3. Stop after the combined character count. Every queue should be empty. Punctuation and digits each occupy one position.
4. For a dry run, rail payloads `AE`, `BD`, and `C` yield `ABCDE` in the cycle.

**Submit** · The rebuilt flag.

## 8. Grid Courier

**Files** · `grid.txt`, `coordinates.txt`  
**Tools** · Python indexing and `bytes.fromhex()`.

1. Skip the column header in `grid.txt`. For each of the six remaining rows, use its six symbols after the row label.
2. Read the whitespace-separated pairs in `coordinates.txt`. For each pair, use the first digit as the row and the second as the column. Subtract one from each for zero-based array indexing.
3. Append the selected symbols in coordinate order. Confirm the stream contains only hex digits and has an even length, then decode it as ASCII bytes.
4. A short check is that the first six hex digits should read `574542`, the bytes for `WEB`.

**Submit** · The flag produced after the hex decoding step.

## 9. Keyed Receipt

**Files** · `key.hex`, `receipts.json`  
**Tools** · Node.js `createHmac()` or Python `hmac` and `hashlib`.

1. Decode `key.hex` to raw key bytes.
2. For each receipt, Base64-decode `body` and compute HMAC-SHA256 on those exact bytes. Compare its hex result with `tag`.
3. Collect the top-level numeric `id` from each matching receipt. Expect 32 IDs. Sort them numerically and join with commas.
4. Example format for three sample IDs is `2,9,14`. The challenge requires all 32 valid IDs from your archive.

**Submit** · The comma-separated IDs in the evidence checkpoint, then the returned flag in the workspace.

## 10. Remainder Relay

**Files** · `remainders.csv`  
**Tools** · Python `csv.DictReader`, modular arithmetic, and `bytes()`.

1. Parse the CSV columns `position`, `mod5`, `mod7`, and `mod11` as integers.
2. For each row, try integers 0 through 255. Keep the unique `n` that satisfies `n % 5 == mod5`, `n % 7 == mod7`, and `n % 11 == mod11` together. The product `5 × 7 × 11 = 385` exceeds the byte range, so two bytes cannot share all three remainders.
3. Use row 0 as a check. Its remainder tuple `(0, 2, 10)` recovers decimal `65`, ASCII `A`. Exclude that warm-up row from the answer.
4. Sort the remaining bytes by `position`, assemble them, and decode as ASCII.

**Submit** · The flag from the assembled bytes.

## 11. Trusted Manifest

**Files** · `trusted.pem`, `manifests.json`, `fragments.json`  
**Tools** · Node.js `verify()`, `createHash()`, and `Buffer.concat()`.

1. Build a lookup table from SHA-256 hex digest to raw bytes for each Base64 entry in `fragments.json`.
2. Sort the manifest groups by their outer `group` field. In each group, verify each candidate's Ed25519 `signature` over its exact Base64-decoded `body` with `trusted.pem`. Both fields are Base64.
3. Take the single valid candidate per group. Parse its decoded JSON, confirm its inner `group` agrees, and use `fragmentDigest` to select the fragment bytes from the lookup table.
4. Concatenate the 16 selected fragments in ascending group order with no separator. Compute SHA-256 once over the complete buffer.

**Check** · The digest in the valid signed body identifies a fragment independently of its position in the shuffled asset list.  
**Submit** · The 64-character SHA-256 hex digest in the evidence checkpoint.

## 12. Sealed Route

**Files** · `dispatch.txt`, `register.json`, `key.hex`, `envelope.json`, `route.bin`  
**Tools** · Node.js `createDecipheriv()`, `Buffer`, and binary file reading.

1. Take the entry code from the first line of `dispatch.txt` and find the same `entry` in `register.json`. Read that record's `routeId` and `sequence`.
2. Build the additional authenticated data (AAD) as UTF-8 text `routeId:sequence`. Render the sequence in decimal without padding or a newline. For example, a record with `routeId` of `COAST` and sequence 9 uses `COAST:9`. Use the entry from your own dispatch.
3. Decode the 32-byte key from `key.hex`. Read `nonce` and `tag` as hex from `envelope.json`. Read `route.bin` as a binary buffer.
4. Open with AES-256-GCM and the exact AAD. With the helper below, pass the fields from `envelope.json` plus the computed `aad` and the `ciphertext` from `raw("route.bin").toString("base64")`.
5. Confirm GCM finalization succeeds, then decode the plaintext as UTF-8.

**Submit** · The decrypted flag.

## 13. Branch to Root

**Files** · `records.json`, `example.json`  
**Tools** · Node.js `createHash()`, `Buffer`, and the Merkle helpers below.

1. Read the ordered Base64 `records` array, zero-based `index`, and expected hex `root` from `records.json`.
2. Decode each record and hash it as `SHA256(0x00 || record_bytes)`. Hash an internal node as `SHA256(0x01 || left_hash_bytes || right_hash_bytes)`. Here `||` means byte concatenation.
3. For any subtree with more than one record, split at the largest power of two strictly below its leaf count. Use the prefix as the left subtree and the remainder as the right. The hash of the original tree should match `root`. For three leaves, this gives `node(node(leaf0, leaf1), leaf2)`.
4. Walk down the subtree containing `index`. On the way back up, append the root hash of the other child at each split. This puts the closest sibling first. For example, the three-leaf tree at index 1 gives `[leaf0, leaf2]`.
5. Compare both the root and path from `example.json` before running on the real records.

**Submit** · The sibling hashes as comma-separated hex in the evidence checkpoint. Include only the siblings in bottom-up order.

## 14. Dispatch Key

**Files** · `parameters.json`, `indexes.json`, the candidate `bundle-*.json` files, `example.json`  
**Tools** · Node.js `hkdfSync()`, `createHmac()`, and `createDecipheriv()`.

1. Read `ikm` and `salt` from `parameters.json` as hex bytes. Derive 32 bytes with HKDF-SHA256 using the exact UTF-8 `verifyInfo` string. Repeat with `decryptInfo` and the same IKM and salt for a separate 32-byte decrypt key.
2. Use the verification key to compute HMAC-SHA256 on each Base64-decoded `body` in `indexes.json`. Compare against each hex `tag` and keep the single match.
3. Parse the authenticated body JSON and read its `file` field. Open that named bundle using the decryption key and its `nonce`, `aad`, `tag`, and `ciphertext` fields.
4. If HKDF output is unexpected, use the example's hex `ikm` and `salt`, text `info`, and expected hex `key` to test the derivation.

**Submit** · The bundle's authenticated plaintext flag.

## 15. Threshold Archive

**Files** · `shares.json`, `example.json`  
**Tools** · Python 3 modular arithmetic or Node.js with the interpolation helper below.

1. Read the field size 257 and threshold 3. Choose any three shares with distinct `x` values. Each share contains a `values` array. Keep element `i` associated with byte position `i` throughout recovery.
2. For each chosen share `j`, calculate its Lagrange weight at zero. The formula is `weight_j = product(-x_k) / product(x_j - x_k) mod 257` over the other chosen shares `k`. Compute division with a modular inverse, such as `pow(denominator % 257, -1, 257)` in Python.
3. Recover position `i` as `sum(weight_j * share_j.values[i]) % 257`. Repeat for every position. A share value can be 256, so keep share arrays as integers during interpolation. Every recovered plaintext position should land in 0 through 255.
4. Test with the sample points `(1,104)`, `(2,131)`, and `(3,168)`. Recovering `87` at zero verifies the arithmetic. Convert the real result to ASCII.

**Submit** · The reconstructed flag.

## 16. Envelope Locker

**Files** · `recipient.json`, the `training-key-*.pem` files, `wrapped-key.bin`, `envelope.json`  
**Tools** · Node.js `createPublicKey()`, `createHash()`, `privateDecrypt()`, and `createDecipheriv()`.

1. Read the expected `spkiFingerprint` hex value. For each supplied private PEM, derive its public key using `createPublicKey(privatePem)`. Export it with `{ type: "spki", format: "der" }` and SHA-256 hash those DER bytes.
2. Choose the private PEM whose derived fingerprint matches. Keep the original PEM for unwrapping.
3. Read `wrapped-key.bin` as binary and call `privateDecrypt()` with the matching key, `padding: constants.RSA_PKCS1_OAEP_PADDING`, and `oaepHash: "sha256"`. The archive uses SHA-256 for OAEP and MGF1 with an empty label.
4. Check that the unwrap returns exactly 32 bytes. Use those bytes as the AES-256-GCM content key and the fields in `envelope.json` to open the message.

**Check** · The expected fingerprint is over the DER encoding of the public key in SPKI format. Hashing the PEM text changes the input.  
**Submit** · The decrypted flag.

## 17. Dual-Control Recovery

**Files** · `inventory-key.pem`, `inventory.json`, `ticket.json`, `shares.json`, `current.json`, `older.json`  
**Tools** · Node.js `verify()`, `createHash()`, modular interpolation, and `createDecipheriv()`.

1. Verify the Ed25519 signature on the decoded `inventory.json` body using `inventory-key.pem`. Parse the authenticated body as an array of inventory entries.
2. Select the entry whose `archiveId` and `date` both match the ticket. It supplies the `recoverySet`, the authorized `revision` filename, and a `shares` map from share ID to digest.
3. For each candidate share, decode its Base64 `body` and compare its SHA-256 hex digest with the selected inventory entry's `shares[id]`. A damaged share or an ID from another recovery set will fail this check. Parse valid bodies and check their `recoverySet`.
4. Take the two valid shares with distinct `x` values. Use the same modulo-257 interpolation at zero as in Threshold Archive, with threshold 2 this time. Confirm the result is 32 bytes.
5. Open the exact file named by the signed `revision` using that content key and the envelope's AES-256-GCM parameters.

**Submit** · The flag from the authorized revision.

## 18. The Rotating Signer

**Files** · `root.pem`, `policy.json`, `manifests.json`, `evidence.bin`  
**Tools** · Node.js `verify()`, `Buffer.subarray()`, and `createHash()`.

1. Verify the policy's decoded body with the pinned `root.pem` key. Parse the authenticated `release`, `delegatedKeys`, and `revoked` fields.
2. Build a map from authorized key ID to PEM. A key must match `release.namespace`, satisfy `from <= release.epoch <= to`, and have no revocation for that ID with `effective <= release.epoch`. A revocation at the release epoch is already effective.
3. For each numbered manifest group, use the candidate's `signer` to look up its public key. Verify the Ed25519 signature over the exact decoded body. Keep the single candidate with both signer authorization and a valid signature, then confirm its inner `group` matches the outer group.
4. Read `evidence.bin` as bytes. For each chosen record, take the range `evidence.subarray(offset, offset + length)`, using its signed byte offset and length. Bounds-check each range.
5. Concatenate the ranges by ascending group number, then hash the result with SHA-256.

**Submit** · The evidence digest as hex in the checkpoint.

## 19. Out-of-Order Backup

**Files** · `content-key.hex`, `manifest.json`, `chunks.json`  
**Tools** · Node.js `createDecipheriv()`, `createHash()`, and `Buffer.concat()`.

1. Decode the content key from hex. Index the manifest's expected plaintext `sha256` values by their one-based `index`.
2. For every candidate chunk, construct the exact UTF-8 AAD `vault:<index>` using its number and no newline. Authenticate and decrypt with AES-256-GCM using that key, the candidate nonce, tag, and Base64 ciphertext. Discard any candidate for which finalization fails.
3. SHA-256 hash the authenticated plaintext. Keep it only if it matches the manifest digest for that index. A stale revision can pass GCM authentication and still fail the digest comparison.
4. Check that exactly one matching plaintext exists for each index 1 through 4. Concatenate those bytes in numeric order.

**Submit** · The flag from the reconstructed backup.

## 20. The Evidence Ledger

**Files** · `ledger.pem`, `ledger.json`  
**Tools** · Node.js `verify()`, `createHash()`, and the RFC 9162 Merkle helpers below.

1. Verify the Ed25519 signature on `trustedCheckpoint` using `ledger.pem`. Decode and parse its signed body. It commits to the original five records.
2. For each candidate, verify the signature on its `checkpoint` using the same key. Decode its body, confirm the size is nine, and recompute the Merkle root from its ordered Base64 `records`. The candidate root must agree with the signed root.
3. Rebuild the Merkle root of the candidate's first five records and compare it with the trusted root. A signature can authenticate a candidate that fails this prefix check.
4. Check the candidate's supplied `consistency` array. For the exact 5-to-9 shape, build these five hashes in order using zero-based leaf numbers.

   | Proof entry | Expected hash |
   | --- | --- |
   | 0 | `leaf(4)` |
   | 1 | `leaf(5)` |
   | 2 | `node(leaf(6), leaf(7))` |
   | 3 | Merkle root of records 0–3 |
   | 4 | `leaf(8)` |

   With those entries named `p0` through `p4`, the trusted root is `node(p3, p0)`. The candidate root is `node(node(p3, node(node(p0, p1), p2)), p4)`. Compare both. Keep the single candidate that passes the signature, root, prefix, and proof checks.
5. Build the bottom-up inclusion path in the accepted nine-record tree at `receiptIndex`. Use the same tree rules as Branch to Root.
6. Serialize the accepted root, the five ordered consistency hashes, and the receipt's inclusion hashes as JSON. Use lowercase hex for every hash. The template below shows the field layout.

   ~~~json
   {"root":"<accepted root>","consistency":["<p0>","<p1>","<p2>","<p3>","<p4>"],"inclusion":["<closest sibling>","<next sibling>"]}
   ~~~

   Use every hash from your inclusion path. Its length depends on the receipt position.

**Submit** · The complete JSON object in the evidence checkpoint.

## 21. Roaster’s Receipts

**Files** · `receipt-key.hex`, `receipts.json`, `dispatch.json`  
**Tools** · Node.js `createHmac()`, `createHash()`, `hkdfSync()`, and `createDecipheriv()`.

1. Decode the receipt key from hex and set the running digest to `receipts.start`. Read the eight groups in array order, with expected sequence numbers starting at 1.
2. For every candidate in a group, decode `body` from Base64 and verify its HMAC-SHA256 `tag` using the receipt key. Parse authenticated bodies and check both `sequence` and `previous`. The latter must equal the current running digest.
3. Keep the unique candidate satisfying all three checks. Set the running digest to the SHA-256 hex of its raw decoded body. Use that digest when checking the next group.
4. Once all groups are processed, derive 32 bytes with HKDF-SHA256. Use the receipt key as IKM, the hex-decoded final running digest as salt, and UTF-8 `roaster/archive/v1` as info.
5. Open `dispatch.json` with the derived key and its AES-256-GCM fields.

**Check** · A different chain can have correctly authenticated receipts. Its predecessor value will diverge from the accepted sequence.  
**Submit** · The dispatch plaintext flag.

## 22. Gallery Release

**Files** · `curator.pem`, `release.pem`, `manifests.json`, `assets.json`  
**Tools** · Node.js `verify()`, `createHash()`, and `Buffer.concat()`.

1. Base64-decode each asset into raw bytes and build a SHA-256 hex to asset lookup.
2. In each manifest group, Base64-decode the candidate's `body`. Verify the `curator` signature over those bytes with `curator.pem`. Verify the `release` signature over those same bytes with `release.pem`. Both signatures are Base64.
3. Choose the single manifest per group that passes both checks. Parse its body and use `assetDigest` to fetch the asset bytes. Record the signed `panel` number with the asset.
4. Confirm panels 1 through 12 are present. Concatenate their asset bytes in ascending panel order with no separator and hash the whole gallery with SHA-256.

**Submit** · The gallery digest as hex in the evidence checkpoint.

## 23. Blend Audit

**Files** · `audit.pem`, `checkpoint.json`, `batches.json`  
**Tools** · Node.js `verify()`, `createHash()`, and the Merkle helpers below.

1. Verify the signed checkpoint with `audit.pem`. Read its `size`, `root`, and two zero-based `positions` from the authenticated body.
2. Each entry in `batches.json` is an ordered array of Base64 records. Compute the RFC 9162 root of each candidate with the declared size. Keep the batch whose root matches the signed root.
3. Make an inclusion path for the first checkpoint position and one for the second. Preserve the position order from the checkpoint and the bottom-up sibling order within each path.
4. Concatenate the raw sibling hashes of the first path and then the second, with no separators. If your path code returns hex strings, decode those strings into bytes first. Hash the combined buffer with SHA-256. The root and leaf hashes have no separate fields in this submission.

**Submit** · The combined paths' SHA-256 hex digest in the evidence checkpoint.

## 24. Parity Vault

**Files** · `keeper.pem`, `manifest.json`, `key.hex`, `parity.bin`, `shard-1.bin` through `shard-4.bin`  
**Tools** · Node.js `verify()`, `createHash()`, bytewise XOR, and `createDecipheriv()`.

1. Verify the Ed25519 signature on the manifest body with `keeper.pem`. Parse the authenticated `digests`, `parityDigest`, `nonce`, `tag`, and `aad`.
2. Read the binary parity and shard files. Check the parity file's SHA-256 against `parityDigest` and compare the digest of shard number `n` with `digests[n - 1]`. Expect exactly one shard mismatch and equal file lengths.
3. Copy the parity bytes to a working buffer. XOR the corresponding byte from each of the three good shards into each position. This cancels their contributions to the original parity and leaves the missing shard.
4. Hash the reconstructed shard and compare it with its signed digest before replacing it in the array.
5. Concatenate all four shards in numeric order to recover the binary ciphertext. Supply it with the manifest's AES-GCM fields and the hex-decoded key. Keep the UTF-8 result before the first NUL padding byte after successful finalization.

**Submit** · The recovered flag without padding.

## 25. Domain Junction

**Files** · `ticket.json`, `records.json`, `envelope.json`  
**Tools** · Node.js `hkdfSync()`, `createHmac()`, `createHash()`, and `createDecipheriv()`.

1. Read the expected `session` and ordered `roles` from the ticket. Hex-decode its `ikm` and `salt`.
2. For each expected role, derive a 32-byte HMAC key with HKDF-SHA256 using the ticket IKM, ticket salt, and UTF-8 info `junction/role/<role>`. Substitute the exact role text, such as `junction/role/sender`.
3. For each record group at zero-based slot `i`, keep the unique candidate whose decoded body satisfies three context checks and one integrity check. Its session must match the ticket, its sequence must equal `i + 1`, its role must equal `roles[i]`, and HMAC-SHA256 on the exact decoded bytes with that role key must match its hex tag.
4. Join the original decoded bodies in sequence, inserting exactly one byte `0x0A` between adjacent bodies. Use no trailing LF. Hash that buffer with SHA-256.
5. Derive the 32-byte AES key using the same IKM, the raw transcript digest as the new salt, and UTF-8 info `junction/content/v1`. Open `envelope.json` with that key.

**Check** · Re-serialized JSON and platform-specific CRLF line breaks can alter the transcript digest. An authentic record can still belong to another session.  
**Submit** · The final dispatch flag.

## 26. Clockwork Capsules

**Files** · `clock.pem`, `schedule.json`, `cadence.json`, `middle.json`, `final.json`  
**Tools** · Node.js `BigInt`, `verify()`, `createHash()`, and `createDecipheriv()`.

1. Verify the schedule's Ed25519 signature with `clock.pem`. Parse the authenticated body and read the hexadecimal `modulus`, the hexadecimal `firstSeed`, and the ordered `steps` array.
2. For the current step, convert the seed and modulus with `BigInt("0x" + hexString)`. Starting from the seed, repeat `residue = (residue * residue) % modulus` exactly `step.rounds` times. Keep the arithmetic in `BigInt`.
3. Encode the final residue as exactly 16 unsigned big-endian bytes. In Node.js, convert it to hex, left-pad to 32 hex characters with zeroes, and decode. SHA-256 hash those 16 bytes and use the 32 raw digest bytes as the AES-256-GCM key.
4. Open the file named by `step.file` using that key and the file's envelope fields. For each intermediate capsule, parse the plaintext JSON and use its hexadecimal `nextSeed` for the next step. The final capsule yields the flag.
5. To check the arithmetic separately, seed `3` modulo `17` after two rounds gives `(3² mod 17)² mod 17 = 13`. The 16-byte representation ends in `0D` with 15 leading zero bytes.

**Submit** · The final capsule's plaintext flag.

## 27. Witness Quorum

**Files** · `policy.json`, `ballots.json`, `snapshots.json`  
**Tools** · Node.js `verify()`, `Map`, `Set`, `createHash()`, and the Merkle helpers below.

1. Read `index`, `size`, `requiredWitnesses`, and the ordered `witnesses` PEM array from the policy.
2. For each ballot, use its zero-based `witness` as a key index. Verify its Ed25519 signature over the Base64-decoded body. Parse valid bodies and keep the ones whose `size` matches the policy.
3. Group ballots with identical decoded body bytes. A hex encoding of those bytes is a convenient map key. Within each group, put the witness indices in a set so repeated votes from an index count once. The winning group must meet the quorum threshold. The shipped policy requires three distinct witnesses for a size-11 checkpoint.
4. Read the winning body root. Find the ordered Base64 snapshot with the policy's size and that recomputed Merkle root.
5. Compute the bottom-up inclusion path at the policy's zero-based `index`. Concatenate the accepted root's 32 raw bytes followed by each 32-byte sibling hash in path order. Hash that buffer once with SHA-256.

**Submit** · The digest of the accepted root and proof as hex in the evidence checkpoint.

## Offline helpers

Save this block as `crypto-helpers.cjs` inside a local practice folder. Run scripts from the directory containing the downloaded archive files. Each helper consumes the encodings used by these archives.

~~~javascript
const { readFileSync } = require("node:fs");
const {
  createDecipheriv, createHash, createHmac, hkdfSync, verify,
} = require("node:crypto");

const raw = (name) => readFileSync(name);
const text = (name) => raw(name).toString("utf8");
const json = (name) => JSON.parse(text(name));
const b64 = (value) => Buffer.from(value, "base64");

function hex(value) {
  const trimmed = value.trim();
  if (!/^(?:[0-9a-f]{2})*$/i.test(trimmed)) throw new Error("Invalid hex");
  return Buffer.from(trimmed, "hex");
}

const sha = (bytes) => createHash("sha256").update(bytes).digest();
const shaHex = (bytes) => sha(bytes).toString("hex");
const mac = (key, bytes) => createHmac("sha256", key).update(bytes).digest("hex");
const hkdf = (ikm, salt, info) =>
  Buffer.from(hkdfSync("sha256", ikm, salt, Buffer.from(info, "utf8"), 32));

function signed(key, record) {
  return verify(null, b64(record.body), key, b64(record.signature));
}

function open(key, envelope) {
  const decipher = createDecipheriv("aes-256-gcm", key, hex(envelope.nonce));
  decipher.setAAD(Buffer.from(envelope.aad, "utf8"));
  decipher.setAuthTag(hex(envelope.tag));
  return Buffer.concat([
    decipher.update(b64(envelope.ciphertext)),
    decipher.final(),
  ]);
}

const leaf = (bytes) => sha(Buffer.concat([Buffer.of(0), bytes]));
const node = (left, right) => sha(Buffer.concat([Buffer.of(1), left, right]));

function splitPoint(n) {
  let split = 1;
  while (split * 2 < n) split *= 2;
  return split;
}

function merkleRoot(records) {
  if (records.length === 0) return sha(Buffer.alloc(0));
  if (records.length === 1) return leaf(records[0]);
  const split = splitPoint(records.length);
  return node(merkleRoot(records.slice(0, split)), merkleRoot(records.slice(split)));
}

function inclusionPath(records, index) {
  if (!Number.isInteger(index) || index < 0 || index >= records.length) {
    throw new Error("Receipt index outside tree");
  }
  if (records.length === 1) return [];
  const split = splitPoint(records.length);
  const left = records.slice(0, split);
  const right = records.slice(split);
  if (index < split) {
    return [...inclusionPath(left, index), merkleRoot(right)];
  }
  return [...inclusionPath(right, index - split), merkleRoot(left)];
}

function interpolate257(shares) {
  const mod = (n) => ((n % 257) + 257) % 257;
  const width = shares[0]?.values.length;
  if (!width || new Set(shares.map(({ x }) => x)).size !== shares.length ||
      shares.some(({ values }) => values.length !== width)) {
    throw new Error("Use distinct shares with equal lengths");
  }
  const weights = shares.map(({ x }, i) => {
    let numerator = 1;
    let denominator = 1;
    for (const [j, other] of shares.entries()) {
      if (i === j) continue;
      numerator = mod(numerator * -other.x);
      denominator = mod(denominator * (x - other.x));
    }
    let inverse = 1;
    while (inverse < 257 && mod(denominator * inverse) !== 1) inverse++;
    if (inverse === 257) throw new Error("Share coordinates collide modulo 257");
    return mod(numerator * inverse);
  });
  const bytes = shares[0].values.map((_, i) => {
    const value = mod(shares.reduce((sum, share, j) => sum + weights[j] * share.values[i], 0));
    if (value === 256) throw new Error("Recovered value lies outside the byte range");
    return value;
  });
  return Buffer.from(bytes);
}

module.exports = {
  raw, text, json, b64, hex, sha, shaHex, mac, hkdf, signed, open,
  leaf, node, merkleRoot, inclusionPath, interpolate257,
};
~~~

For Branch to Root, save this as `solve-branch.cjs` next to the helper. Run `node solve-branch.cjs example.json` to test the supplied example, then `node solve-branch.cjs` to print the checkpoint answer from `records.json`.

~~~javascript
const assert = require("node:assert/strict");
const { json, b64, merkleRoot, inclusionPath } = require("./crypto-helpers.cjs");

const { records, index, root, proof } = json(process.argv[2] ?? "records.json");
const bytes = records.map(b64);
assert.equal(merkleRoot(bytes).toString("hex"), root.toLowerCase());
const path = inclusionPath(bytes, index).map((hash) => hash.toString("hex"));
if (proof) assert.deepEqual(path, proof);
console.log(path.join(","));
~~~

### Practice checks

- For a direct flag, recover the exact `WEBSEC{...}` text and confirm it is accepted in the workspace.
- For a checkpoint, record the expected format before computing it. Count the IDs or proof nodes, and check that a single SHA-256 hex digest has 64 characters.
- When a signature, MAC, or digest fails, inspect the raw input first. Look for hex or Base64 strings passed as text, JSON that was written again after parsing, and changed line endings.
- When AES-GCM finalization fails, compare all five inputs against the archive instructions. Check the key, nonce, AAD, tag, and ciphertext before making other changes.
- When a Merkle root matches but the checkpoint rejects the proof, review the zero-based index, sibling order, and whether the answer expects hex strings or a hash of decoded bytes.

### Repository references

These walkthroughs follow the archive definitions and the reference solve tests. The tests generate ten variants per challenge using fixture flags. [Classical puzzles](../backend/src/modules/labs/crypto-classical-puzzles.ts) · [Modern puzzles](../backend/src/modules/labs/crypto-modern-puzzles.ts) · [Advanced puzzles](../backend/src/modules/labs/crypto-advanced-puzzles.ts) · [Competition puzzles](../backend/src/modules/labs/crypto-competition-puzzles.ts) · [Reference solvers](../backend/src/modules/labs/crypto-puzzle-solvers.spec.ts)
