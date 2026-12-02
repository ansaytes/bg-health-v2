import { describe, expect, it } from 'vitest';

import { parseChecklistItemName } from '@/components/administrator/ChecklistItemLabel';

describe('parseChecklistItemName', () => {
  it('separates a short item name from its parenthetical inspection guidance', () => {
    expect(parseChecklistItemName(
      'Fisik Kotak P3K & Penempatan (Kokoh, Penempatan di dinding, Mudah dijangkau, Bersih, Bertanda Palang Hijau)',
    )).toEqual({
      label: 'Fisik Kotak P3K & Penempatan',
      detail: 'Kokoh, Penempatan di dinding, Mudah dijangkau, Bersih, Bertanda Palang Hijau',
    });
  });

  it('keeps short checklist names unchanged', () => {
    expect(parseChecklistItemName('Kasa steril terbungkus')).toEqual({
      label: 'Kasa steril terbungkus',
      detail: '',
    });
  });

  it('does not treat a long item name as a separate explanation', () => {
    expect(parseChecklistItemName('Mesin, oli mesin & air radiator')).toEqual({
      label: 'Mesin, oli mesin & air radiator',
      detail: '',
    });
  });
});
