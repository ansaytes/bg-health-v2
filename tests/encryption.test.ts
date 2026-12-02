import { describe, expect, it } from 'vitest';
import { encryptEmployee } from '../scripts/lib/encryption.mjs';

describe('encryptEmployee', () => {
  it('keeps hash columns present when optional national ID is missing', () => {
    const originalKey = process.env.ENCRYPTION_KEY;
    process.env.ENCRYPTION_KEY = 'a'.repeat(64);

    try {
      const base = {
        nik: '12345',
        national_id: null,
        phone_number: null,
        place_of_birth: null,
        address: null,
      };
      const withNationalId = encryptEmployee({ ...base, national_id: '1234567890' });
      const withoutNationalId = encryptEmployee(base);

      expect(Object.keys(withoutNationalId).sort()).toEqual(Object.keys(withNationalId).sort());
      expect(withoutNationalId.national_id_hash).toBeNull();
    } finally {
      if (originalKey === undefined) delete process.env.ENCRYPTION_KEY;
      else process.env.ENCRYPTION_KEY = originalKey;
    }
  });
});
