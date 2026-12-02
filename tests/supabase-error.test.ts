import { describe, expect, it } from 'vitest';
import { summarizeSupabaseError } from '../scripts/lib/supabase-error.mjs';

describe('Supabase error summaries', () => {
  it('identifies unique constraint conflicts without exposing conflicting values', () => {
    const summary = summarizeSupabaseError(409, JSON.stringify({
      code: '23505',
      message: 'duplicate key violates unique constraint "employees_national_id_hash_key"',
      details: 'Key (national_id_hash)=(sensitive-value) already exists.',
    }));

    expect(summary).toBe(
      'status 409 (23505): unique constraint conflict on employees_national_id_hash_key',
    );
    expect(summary).not.toContain('sensitive-value');
  });

  it('reports invalid dates without including the value from the spreadsheet', () => {
    const summary = summarizeSupabaseError(400, JSON.stringify({
      code: '22008',
      message: 'date/time field value out of range: "2030-02-31"',
    }));

    expect(summary).toBe('status 400 (22008): date/time value out of range');
    expect(summary).not.toContain('2030-02-31');
  });
});
