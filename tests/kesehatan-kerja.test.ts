import { describe, expect, it } from 'vitest';

import {
  ITEM_INSPEKSI,
  KATEGORI_LABEL,
  normalisasiNilai,
  nilaiInspeksi,
  temuanDariHasil,
} from '@/lib/sanitasi-inspeksi';
import { hitungIsbb, nilaiGetaran, nilaiIsbb, nilaiKimia } from '@/lib/higiene-fisika-kimia';
import { nilaiEfektivitas, normalisasiKelaikan, ringkasEfektivitas } from '@/lib/pengendalian-efektivitas';
import { paketMcuDariHra } from '@/lib/mcu-paket-hra';
import { JENIS_META, JENIS_INSPEKSI_LIST, DEPARTEMEN_BAWAAN, FREKUENSI_HARI_BAWAAN } from '@/lib/inspeksi-program';

/* ════════════ SANITASI — N/A, rasio shift, temuan ════════════ */

describe('sanitasi: setiap item punya kategori berlabel', () => {
  it('tidak ada item yang kategorinya tanpa label', () => {
    for (const it of ITEM_INSPEKSI) {
      expect(KATEGORI_LABEL[it.kategori], `kategori ${it.kategori} (${it.key})`).toBeTruthy();
    }
  });
});

describe('sanitasi: N/A bukan pelanggaran', () => {
  it('N/A tidak mengurangi skor kepatuhan', () => {
    const r = nilaiInspeksi({ toilet_disabilitas: 'NA', kebersihan_toilet: 'SESUAI' });
    const na = r.items.find((i) => i.key === 'toilet_disabilitas');
    expect(na?.status).toBe('na');
    // hanya 1 item dinilai (kebersihan_toilet) dan sesuai → 100%
    expect(r.ringkasan.persenSesuai).toBe(100);
    expect(r.ringkasan.na).toBe(1);
  });

  it('Tidak Ada tetap pelanggaran', () => {
    const r = nilaiInspeksi({ toilet_disabilitas: 'TIDAK_ADA' });
    const item = r.items.find((i) => i.key === 'toilet_disabilitas');
    expect(item?.status).toBe('tidak_sesuai');
    expect(r.ringkasan.persenSesuai).toBe(0);
  });

  it('normalisasiNilai menerima penulisan lama N/A & TIDAK_BERLAKU', () => {
    const n = normalisasiNilai({ a: 'N/A', b: 'TIDAK_BERLAKU', c: '12', d: 'SESUAI' });
    expect(n.a).toBe('NA');
    expect(n.b).toBe('NA');
    expect(n.c).toBe(12);
    expect(n.d).toBe('SESUAI');
  });
});

describe('sanitasi: rasio toilet memakai pekerja per satu waktu kerja', () => {
  it('total pekerja 80 tetapi per shift 40 → 1 toilet pria cukup', () => {
    const tanpaShift = nilaiInspeksi({ pekerja_pria: 80, toilet_pria: 1 });
    expect(tanpaShift.items.find((i) => i.key === 'toilet_pria')?.status).toBe('tidak_sesuai');

    const perShift = nilaiInspeksi(
      { pekerja_pria: 80, toilet_pria: 1 },
      { pekerjaSatuWaktu: { pria: 40 } },
    );
    expect(perShift.items.find((i) => i.key === 'toilet_pria')?.status).toBe('sesuai');
  });
});

describe('sanitasi: temuan untuk PICA', () => {
  it('hanya item tidak_sesuai yang menjadi temuan', () => {
    const { items } = nilaiInspeksi({ toilet_disabilitas: 'TIDAK_ADA', kebersihan_toilet: 'SESUAI', air_koliform: 5 });
    const t = temuanDariHasil(items);
    expect(t.map((x) => x.key).sort()).toEqual(['air_koliform', 'toilet_disabilitas']);
    expect(t.every((x) => x.sumber.length > 0)).toBe(true);
  });
});

/* ════════════ HIGIENE FISIKA & KIMIA ════════════ */

describe('ISBB/WBGT', () => {
  it('rumus dalam ruangan = 0.7 TGB + 0.3 TG', () => {
    expect(hitungIsbb({ tgb: 27, tg: 34 })).toBe(29.1);
  });
  it('rumus luar ruangan memasukkan TDB', () => {
    // 0.7*27 + 0.2*34 + 0.1*31 = 18.9 + 6.8 + 3.1 = 28.8
    expect(hitungIsbb({ tdb: 31, tgb: 27, tg: 34, luarRuangan: true })).toBe(28.8);
  });
  it('data tidak lengkap = null, bukan ditebak', () => {
    expect(hitungIsbb({ tgb: 27 })).toBeNull();
  });
  it('ambang bergantung beban kerja', () => {
    expect(nilaiIsbb(28, 'ringan').status).toBe('memenuhi');
    expect(nilaiIsbb(28, 'sedang').status).toBe('tidak-memenuhi');
    expect(nilaiIsbb(28, null).status).toBe('tidak-dinilai');
  });
});

describe('Getaran', () => {
  it('HAV NAB 5 m/s²', () => {
    expect(nilaiGetaran(4.9, 'tangan').status).toBe('memenuhi');
    expect(nilaiGetaran(5.1, 'tangan').status).toBe('tidak-memenuhi');
  });
  it('WBV NAB 0,5 m/s²', () => {
    expect(nilaiGetaran(0.6, 'seluruh_tubuh').status).toBe('tidak-memenuhi');
    expect(nilaiGetaran(0.4, 'seluruh_tubuh').status).toBe('memenuhi');
  });
});

describe('Bahan kimia', () => {
  const nab = [{ id: 'kimia_co', jenis: 'KIMIA' as const, parameter: 'co', label: 'CO', min: null, max: 25, satuan: 'mg/m³', sumber: 'x' }];
  it('di bawah NAB memenuhi, di atas tidak', () => {
    expect(nilaiKimia('co', 10, nab).status).toBe('memenuhi');
    expect(nilaiKimia('CO', 30, nab).status).toBe('tidak-memenuhi');
  });
  it('parameter tanpa master NAB = tidak dinilai (tidak dikarang)', () => {
    expect(nilaiKimia('unknown', 10, nab).status).toBe('tidak-dinilai');
  });
});

/* ════════════ EFEKTIVITAS PENGENDALIAN ════════════ */

describe('efektivitas pengendalian', () => {
  it('turun dan memenuhi ambang = efektif', () => {
    const h = nilaiEfektivitas({ sumber: 'HIGIENE_ISBB', parameter: 'isbb', nilai_awal: 31, nilai_akhir: 26, ambang: 27 });
    expect(h.status).toBe('efektif');
  });
  it('turun tetapi masih di atas ambang = tidak efektif', () => {
    const h = nilaiEfektivitas({ sumber: 'HIGIENE_ISBB', parameter: 'isbb', nilai_awal: 33, nilai_akhir: 30, ambang: 27 });
    expect(h.status).toBe('tidak_efektif');
    expect(h.memenuhiAmbang).toBe(false);
  });
  it('sanitasi arah naik: capaian harus bertambah', () => {
    expect(nilaiEfektivitas({ sumber: 'SANITASI', parameter: 'skor', nilai_awal: 60, nilai_akhir: 90, ambang: 85 }).status).toBe('efektif');
    expect(nilaiEfektivitas({ sumber: 'SANITASI', parameter: 'skor', nilai_awal: 90, nilai_akhir: 80, ambang: 85 }).status).toBe('tidak_efektif');
  });
  it('tanpa nilai sesudah = belum dinilai', () => {
    expect(nilaiEfektivitas({ sumber: 'PICA', parameter: 'x', nilai_awal: 10, nilai_akhir: null }).status).toBe('belum_dinilai');
  });
  it('ringkasan menghitung persen efektif dari yang dinilai', () => {
    const r = ringkasEfektivitas([
      { sumber: 'PICA', parameter: 'a', nilai_awal: 10, nilai_akhir: 5 },
      { sumber: 'PICA', parameter: 'b', nilai_awal: 5, nilai_akhir: 10 },
      { sumber: 'PICA', parameter: 'c', nilai_awal: 5, nilai_akhir: null },
    ]);
    expect(r.efektif).toBe(1);
    expect(r.tidakEfektif).toBe(1);
    expect(r.belumDinilai).toBe(1);
    expect(r.persenEfektif).toBe(50);
  });
});

describe('kelaikan kerja normalisasi', () => {
  it('menyamakan penulisan antar modul', () => {
    expect(normalisasiKelaikan('Fit')).toBe('FIT');
    expect(normalisasiKelaikan('FIT')).toBe('FIT');
    expect(normalisasiKelaikan('Fit with Note')).toBe('FIT_WITH_NOTE');
    expect(normalisasiKelaikan('Currently Unfit')).toBe('CURRENTLY_UNFIT');
    expect(normalisasiKelaikan(null)).toBe('BELUM_DINILAI');
  });
});

/* ════════════ PAKET MCU DARI HRA ════════════ */

describe('paket MCU Spesifik dari HRA', () => {
  it('hazard kebisingan selalu memunculkan audiometri', () => {
    const r = paketMcuDariHra([{ jenis_hazard: 'Fisika', sumber_hazard: 'Kebisingan genset 95 dB', init_r: 12 }]);
    expect(r.paket.some((p) => /Audiometri/i.test(p))).toBe(true);
    expect(r.sumber).toBe('HRA');
  });
  it('debu silika memunculkan spirometri', () => {
    const r = paketMcuDariHra([{ jenis_hazard: 'Kimia', sumber_hazard: 'Debu silika crusher' }]);
    expect(r.paket.some((p) => /Spirometri/i.test(p))).toBe(true);
  });
  it('tanpa hazard → paket dasar dengan sumber DEFAULT', () => {
    const r = paketMcuDariHra([]);
    expect(r.sumber).toBe('DEFAULT');
    expect(r.paket.length).toBeGreaterThan(0);
  });
  it('high risk menandai pemeriksaan wajib', () => {
    const r = paketMcuDariHra([{ sumber_hazard: 'Bising 90 dB', init_r: 20 }]);
    const audio = r.pemeriksaan.find((p) => p.kode === 'AUDIOMETRI');
    expect(audio?.wajib).toBe(true);
  });
});

/* ════════════ REGRESI: jenis inspeksi baru terdaftar lengkap ════════════ */

describe('jenis inspeksi gizi_kerja terdaftar lengkap', () => {
  it('setiap jenis punya label, frekuensi, dan departemen', () => {
    for (const j of JENIS_INSPEKSI_LIST) {
      expect(JENIS_META[j]?.label, j).toBeTruthy();
      expect(FREKUENSI_HARI_BAWAAN[j], j).toBeGreaterThan(0);
      expect(DEPARTEMEN_BAWAAN[j], j).toBeTruthy();
    }
  });
  it('gizi_kerja adalah jenis sendiri, bukan sanitasi', () => {
    expect(JENIS_INSPEKSI_LIST).toContain('gizi_kerja');
    expect(DEPARTEMEN_BAWAAN.gizi_kerja).not.toBe(DEPARTEMEN_BAWAAN.sanitasi);
  });
});
