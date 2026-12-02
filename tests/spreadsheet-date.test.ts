import { describe, expect, it } from 'vitest';
import { parseSpreadsheetDate } from '../scripts/lib/spreadsheet-date.mjs';

describe('parseSpreadsheetDate', () => {
  it('normalizes valid spreadsheet date formats', () => {
    expect(parseSpreadsheetDate('2026-12-01')).toBe('2026-12-01');
    expect(parseSpreadsheetDate('1/2/2024')).toBe('2024-02-01');
    expect(parseSpreadsheetDate('31/12/30')).toBe('2030-12-31');
  });

  it('rejects impossible dates instead of sending them to Postgres', () => {
    expect(parseSpreadsheetDate('2026-02-31')).toBeNull();
    expect(parseSpreadsheetDate('31/02/2024')).toBeNull();
    expect(parseSpreadsheetDate('29/02/2024')).toBe('2024-02-29');
  });

  it('keeps spreadsheet placeholders empty', () => {
    expect(parseSpreadsheetDate('rehire')).toBeNull();
  });
});
