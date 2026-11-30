import { toCsv } from './csv.util.js';

describe('toCsv', () => {
  const cols = [
    { key: 'name', header: 'Name' },
    { key: 'note', header: 'Note' },
  ];

  it('writes header and rows', () => {
    const csv = toCsv([{ name: 'Rahim', note: 'ok' }], cols);
    expect(csv).toBe('\uFEFFName,Note\r\nRahim,ok');
  });

  it('quotes commas, quotes and newlines', () => {
    const csv = toCsv([{ name: 'A, B', note: 'say "hi"\nbye' }], cols);
    expect(csv).toContain('"A, B"');
    expect(csv).toContain('"say ""hi""\nbye"');
  });

  it('neutralises spreadsheet formulas', () => {
    const csv = toCsv([{ name: '=SUM(A1)', note: '+1' }], cols);
    expect(csv).toContain("'=SUM(A1)");
    expect(csv).toContain("'+1");
  });

  it('handles null and undefined', () => {
    expect(toCsv([{ name: null, note: undefined }], cols)).toBe('\uFEFFName,Note\r\n,');
  });
});
