import { getCryptographyPuzzle } from './cryptography-puzzles';

describe('Cryptography challenge artifacts', () => {
  const flag = 'WEBSEC{crypto_test_fixture}';
  const secret = 'unit-test-secret';

  it('encodes the complete Hex Telegram flag in Base16', () => {
    const telegram = String(getCryptographyPuzzle('hex-telegram')!.build({ flag, run: 'run', secret }).files['telegram.txt']).trim();
    expect(telegram).toMatch(/^[0-9A-F]+$/);
    expect(Buffer.from(telegram, 'hex').toString('ascii')).toBe(flag);
  });

  it('pairs the Split Dispatch downloads and changes the pad for a new run', () => {
    const download = (filename: string, run: string) => Buffer.from(
      String(getCryptographyPuzzle('the-split-dispatch')!.build({ flag, run, secret }).files[filename]).trim(),
      'hex',
    );
    const a = download('dispatch-a.hex', 'run-1');
    const b = download('dispatch-b.hex', 'run-1');

    expect(a.length).toBe(flag.length);
    expect(b.length).toBe(flag.length);
    expect(a.map((byte, index) => byte ^ b[index]).toString('ascii')).toBe(flag);
    expect(download('dispatch-a.hex', 'run-1')).toEqual(a);
    expect(download('dispatch-a.hex', 'run-2')).not.toEqual(a);
  });

  it('exposes only files declared for that challenge', () => {
    expect(getCryptographyPuzzle('toString')).toBeNull();
    expect(Object.keys(getCryptographyPuzzle('hex-telegram')!.build({ flag, run: 'run', secret }).files)).toEqual(['telegram.txt']);
  });

  it.each([
    ['aica-roaster-receipts', 'roasters-receipts'],
    ['aica-gallery-release', 'gallery-release'],
    ['aica-blend-audit', 'blend-audit'],
  ])('resolves legacy slug %s to %s', (legacy, canonical) => {
    expect(getCryptographyPuzzle(canonical)).toBeTruthy();
    expect(getCryptographyPuzzle(legacy)).toBe(getCryptographyPuzzle(canonical));
  });
});
