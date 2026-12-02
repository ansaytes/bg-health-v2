import { describe, expect, it } from 'vitest';
import {
  assertMinimumEligibleEmployees,
  parseCSV,
  resolveColumnIndexes,
} from '../scripts/lib/employee-csv.mjs';

describe('employee CSV parsing', () => {
  it('parses quoted commas, newlines, doubled quotes, and a UTF-8 BOM', () => {
    const rows = parseCSV('\uFEFFNIK,Nama,Note\r\n123,"Puput, Arianto","baris 1\nbaris ""2"""\r\n');

    expect(rows).toEqual([
      ['NIK', 'Nama', 'Note'],
      ['123', 'Puput, Arianto', 'baris 1\nbaris "2"'],
    ]);
  });

  it('rejects a truncated quoted field instead of accepting an incomplete feed', () => {
    expect(() => parseCSV('NIK,Nama\n123,"nama belum ditutup')).toThrow(
      'CSV ends inside a quoted field',
    );
  });

  it('resolves required columns by header even after columns move', () => {
    const indexes = resolveColumnIndexes([
      'Employment Status',
      'Area',
      'NIK',
      'Division',
      'Nama',
      'Employee Status',
    ]);

    expect(indexes).toMatchObject({
      employment_status: 0,
      area: 1,
      nik: 2,
      division: 3,
      nama: 4,
      employee_status: 5,
    });
  });

  it('rejects feeds missing columns used by eligibility checks', () => {
    expect(() => resolveColumnIndexes(['NIK', 'Nama', 'Division', 'Employee Status'])).toThrow(
      'CSV is missing required columns: employment_status.',
    );
  });

  it('rejects ambiguous duplicate headers after normalization', () => {
    expect(() => resolveColumnIndexes(['NIK', ' N.I.K ', 'Nama'])).toThrow(
      'CSV contains a duplicate column header: N.I.K.',
    );
  });

  it('refuses to sync when the eligible count falls below its completeness floor', () => {
    expect(() => assertMinimumEligibleEmployees(3136, 3154)).toThrow(
      'CSV contains 3136 eligible employees; expected at least 3154.',
    );
    expect(() => assertMinimumEligibleEmployees(3154, 3154)).not.toThrow();
  });
});
