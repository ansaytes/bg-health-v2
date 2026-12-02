import { describe, expect, it } from 'vitest';
import {
  clearDuplicateNationalIdHashes,
  selectStaleEmployeeIds,
  selectStaleNationalIdConflictIds,
} from '../scripts/lib/employee-reconciliation.mjs';

describe('employee reconciliation', () => {
  it('selects employees whose NIK hash is no longer eligible, including legacy rows without a hash', () => {
    const existingEmployees = [
      { id: 'keep', nik_hash: 'eligible-hash' },
      { id: 'remove-pkck', nik_hash: 'pkck-hash' },
      { id: 'remove-legacy', nik_hash: null },
    ];

    expect(selectStaleEmployeeIds(existingEmployees, ['eligible-hash'])).toEqual([
      'remove-pkck',
      'remove-legacy',
    ]);
  });

  it('selects stale employee rows that block an eligible national ID hash', () => {
    const existingEmployees = [
      { id: 'stale', nik_hash: 'old-nik', national_id_hash: 'national-id-hash' },
      { id: 'keep', nik_hash: 'current-nik', national_id_hash: 'other-hash' },
    ];
    const eligibleRows = [{
      csvRow: 15,
      employee: { nik_hash: 'current-nik', national_id_hash: 'national-id-hash' },
    }];

    expect(selectStaleNationalIdConflictIds(existingEmployees, eligibleRows)).toEqual(['stale']);
  });

  it('rejects duplicate national IDs among currently eligible spreadsheet rows', () => {
    const eligibleRows = [
      { csvRow: 15, employee: { nik_hash: 'nik-a', national_id_hash: 'duplicate' } },
      { csvRow: 21, employee: { nik_hash: 'nik-b', national_id_hash: 'duplicate' } },
    ];

    expect(() => selectStaleNationalIdConflictIds([], eligibleRows))
      .toThrow('CSV rows 15 and 21 share a national ID');
  });

  it('does not delete an employee that is still eligible when national IDs conflict', () => {
    const existingEmployees = [
      { id: 'active', nik_hash: 'active-nik', national_id_hash: 'incoming-national-id' },
    ];
    const eligibleRows = [
      { csvRow: 15, employee: { nik_hash: 'new-nik', national_id_hash: 'incoming-national-id' } },
      { csvRow: 16, employee: { nik_hash: 'active-nik', national_id_hash: 'other-id' } },
    ];

    expect(() => selectStaleNationalIdConflictIds(existingEmployees, eligibleRows))
      .toThrow('CSV row 15 conflicts with another eligible employee');
  });

  it('keeps duplicate eligible employees and clears only their unique national ID hashes', () => {
    const eligibleRows = [
      { csvRow: 15, employee: { nik_hash: 'nik-a', national_id_hash: 'duplicate' } },
      { csvRow: 21, employee: { nik_hash: 'nik-b', national_id_hash: 'duplicate' } },
      { csvRow: 22, employee: { nik_hash: 'nik-c', national_id_hash: 'unique' } },
    ];

    expect(clearDuplicateNationalIdHashes(eligibleRows)).toEqual([[15, 21]]);
    expect(eligibleRows.map(row => row.employee.national_id_hash)).toEqual([null, null, 'unique']);
  });
});
