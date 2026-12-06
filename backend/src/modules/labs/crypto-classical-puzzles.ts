import { hkdfSync } from 'node:crypto';
import { b64, hex, jsonFile, mac, puzzleBytes, sha, shuffle, type PuzzleDefinition } from './crypto-puzzle-utils';

function shiftText(text: string, shiftFor: (index: number) => number) {
  let index = 0;
  return text.replace(/[a-z]/gi, (letter) => {
    const code = letter.charCodeAt(0);
    const start = code <= 90 ? 65 : 97;
    return String.fromCharCode(start + (code - start + shiftFor(index++)) % 26);
  });
}

const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';

export const classicalPuzzles: Record<string, PuzzleDefinition> = {
  'hex-telegram': {
    suggestedTools: ['Python 3 · bytes.fromhex()'],
    archiveNote: 'The maintenance printer uses two marks per byte and preserves leading zeroes.',
    solution: 'Decode the uppercase hexadecimal in telegram.txt as ASCII and submit the complete flag.',
    build: ({ flag }) => ({ files: { 'telegram.txt': hex(Buffer.from(flag)) + '\n' } }),
  },
  'base64-postcard': {
    suggestedTools: ['Python 3 · base64', 'Python 3 · json'],
    archiveNote: 'The gateway numbered each line before shuffling the log. Lines were split after encoding. Take the text after each colon.',
    solution: 'Sort the numbered payload lines, join them, and decode standard Base64. Parse the UTF-8 JSON and submit its flag field.',
    build(input) {
      const payload = b64(JSON.stringify({ sender: 'Relay Office', message: 'Your postcard arrived.', flag: input.flag }));
      const lines = payload.match(/.{1,16}/g)!.map((part, i) => `${i + 1}:${part}`);
      return { files: { 'postcard.log': shuffle(lines, puzzleBytes(input, 'postcard-order', lines.length * 4)).join('\n') + '\n' } };
    },
  },
  'clockwork-dispatch': {
    suggestedTools: ['Python 3 · ord() and chr()'],
    archiveNote: 'The maintenance log captured a test pair. The terminal preserves case, digits, and punctuation.',
    solution: 'TEST became ALZA. Shift the ciphertext letters backward by seven, preserving case and nonletters.',
    build: ({ flag }) => ({ files: {
      'maintenance.txt': 'Input: TEST\nOutput: ALZA\nAlphabet: ABCDEFGHIJKLMNOPQRSTUVWXYZ\n',
      'dispatch.txt': shiftText(flag, () => 7) + '\n',
    } }),
  },
  'fingerprint-match': {
    suggestedTools: ['Python 3 · base64 and json', 'Python 3 · hashlib.sha256()'],
    archiveNote: 'Each group has three reports. Decode their body values from Base64, then hash the exact report bytes with SHA-256. Recover the part from each matching report and use the supplied flag template.',
    solution: 'Match each numbered group against its trusted SHA-256. Read the part fields from the selected reports in group order and put them in the flag template.',
    build(input) {
      const suffix = input.flag.slice(-17, -1);
      const trusted: string[] = [];
      const groups = Array.from({ length: 8 }, (_, i) => {
        const part = suffix.slice(i * 2, i * 2 + 2);
        const trueBody = JSON.stringify({ group: i + 1, status: 'reviewed', part }) + '\n';
        trusted.push(sha(trueBody));
        const value = parseInt(part, 16);
        const variants = [trueBody, ...[13, 37].map((offset) =>
          JSON.stringify({ group: i + 1, status: 'reviewed', part: ((value + offset) % 256).toString(16).padStart(2, '0') }) + '\r\n',
        )];
        return { group: i + 1, reports: shuffle(variants, puzzleBytes(input, `report-order:${i}`, 8)).map(b64) };
      });
      return { files: {
        'trusted.json': jsonFile({ digests: trusted, flagTemplate: input.flag.slice(0, -17) + '<joined parts>}' }),
        'reports.json': jsonFile(groups),
      } };
    },
  },
  'the-split-dispatch': {
    suggestedTools: ['Python 3 · bytes.fromhex()', 'Python 3 · bytewise XOR'],
    archiveNote: 'Both files have the same length. Each byte in File A corresponds to the byte at the same position in File B.',
    solution: 'Decode both hexadecimal files, XOR equal byte positions, and read the ASCII flag.',
    build(input) {
      const bytes = Buffer.from(input.flag);
      // Keep artifacts for already running first-release instances reproducible.
      const pad = Buffer.from(hkdfSync('sha256', input.secret, input.run, 'websec:split-dispatch:pad:v1', bytes.length));
      return { files: {
        'dispatch-a.hex': hex(pad) + '\n',
        'dispatch-b.hex': hex(bytes.map((byte, i) => byte ^ pad[i])) + '\n',
      } };
    },
  },
  'keyword-dispatch': {
    suggestedTools: ['Python 3 · itertools.cycle()', 'Python 3 · ord() and chr()'],
    archiveNote: 'Start with the first character of each handover entry. The terminal treats A as zero and advances the keyword only for letters.',
    solution: 'Read the handover initials RELAY, then subtract the repeating Vigenère shifts from ciphertext letters. Copy nonletters through unchanged.',
    build: ({ flag }) => ({ files: {
      'handover.txt': 'Record the arrival.\nExamine the seal.\nLog the delivery.\nArchive the form.\nYield the desk.\n',
      'ciphertext.txt': shiftText(flag, (i) => 'RELAY'.charCodeAt(i % 5) - 65) + '\n',
    } }),
  },
  'rail-yard': {
    suggestedTools: ['Python 3 · collections.deque'],
    archiveNote: 'The dispatch was written on a zigzag starting on the top rail. All characters, including punctuation, took one position. The archive kept each rail in reading order.',
    solution: 'Read one character per step from rails 1, 2, 3, 2, repeating until the rails are empty.',
    build: ({ flag }) => {
      const rails = ['', '', ''];
      const sequence = [0, 1, 2, 1];
      [...flag].forEach((char, i) => { rails[sequence[i % sequence.length]] += char; });
      return { files: { 'rails.txt': rails.map((rail, i) => `${i + 1}:${rail}`).join('\n') + '\n' } };
    },
  },
  'grid-courier': {
    suggestedTools: ['Python 3 · string indexing', 'Python 3 · bytes.fromhex()'],
    archiveNote: 'Coordinates are row then column, with both starting at 1. The characters recovered from the grid form the printer output from a byte stream.',
    solution: 'Look up each row/column pair, concatenate the symbols as hex, and decode the bytes as ASCII.',
    build: ({ flag }) => ({ files: {
      'grid.txt': '    1 2 3 4 5 6\n' + Array.from({ length: 6 }, (_, i) =>
        `${i + 1}   ${[...alphabet.slice(i * 6, i * 6 + 6)].join(' ')}`).join('\n') + '\n',
      'coordinates.txt': [...hex(Buffer.from(flag))].map((char) => {
        const index = alphabet.indexOf(char);
        return `${Math.floor(index / 6) + 1}${(index % 6) + 1}`;
      }).join(' ') + '\n',
    } }),
  },
  'keyed-receipt': {
    suggestedTools: ['Python 3 · hmac and hashlib', 'Python 3 · base64 and json'],
    archiveNote: 'receipts.json contains 64 records. Verify each tag with HMAC-SHA256 over the Base64-decoded body, using the hex key. Submit the 32 authentic numeric IDs in ascending order, separated by commas.',
    solution: 'Decode the shared hex key and each Base64 body. Recalculate HMAC-SHA256, compare the complete tag, and submit all passing IDs sorted numerically.',
    checkpoint: 'Authentic receipt IDs, comma-separated in ascending order',
    build(input) {
      const key = puzzleBytes(input, 'receipt-key', 32);
      const ids = shuffle(Array.from({ length: 64 }, (_, i) => 100 + i), puzzleBytes(input, 'valid-receipt-ids', 252));
      const valid = ids.slice(0, 32).sort((a, b) => a - b);
      const entries = ids.map((id) => {
        const body = jsonFile({ id, currency: 'USD', amountCents: 2090 + id });
        const tagBody = valid.includes(id) ? body : body.replace('USD', 'EUR');
        return { id, body: b64(body), tag: mac(key, tagBody) };
      });
      return {
        files: { 'key.hex': hex(key) + '\n', 'receipts.json': jsonFile(shuffle(entries, puzzleBytes(input, 'receipt-order', 252))) },
        answer: valid.join(','),
      };
    },
  },
  'remainder-relay': {
    suggestedTools: ['Python 3 · csv', 'Python 3 · integer remainder'],
    archiveNote: 'Each row describes one byte by its remainders modulo 5, 7, and 11. Row 0 is a printer test whose original byte is decimal 65. Read the other rows in position order.',
    solution: 'Recover the byte from 0 to 255 that matches all three remainders for each position, or use CRT. Skip the test row and decode the recovered bytes.',
    build: ({ flag }) => ({ files: {
      'remainders.csv': 'position,mod5,mod7,mod11\n' +
        [65, ...Buffer.from(flag)].map((byte, i) => `${i},${byte % 5},${byte % 7},${byte % 11}`).join('\n') + '\n',
    } }),
  },
};
