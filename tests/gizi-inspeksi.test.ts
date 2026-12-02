import { describe, expect, it } from 'vitest';

import { temuanGiziUntukPica } from '@/lib/gizi-inspeksi';

describe('temuan Gizi untuk Register PICA', () => {
  it('membuat satu temuan per item checklist yang tidak sesuai', () => {
    const [temuan] = temuanGiziUntukPica([{
      id: 21,
      site: 'Site A',
      tanggal: '2026-12-01',
      vendor: 'Katering Sehat',
      nama_kantin: 'Kantin Utama',
      jawaban: {
        slhs: 'tidak_sesuai',
        buku_sehat: 'sesuai',
        air_bersih_minum: 'tidak_berlaku',
      },
    }]);

    expect(temuanGiziUntukPica([{
      id: 21,
      jawaban: {
        slhs: 'tidak_sesuai',
        buku_sehat: 'sesuai',
        air_bersih_minum: 'tidak_berlaku',
      },
    }])).toHaveLength(1);
    expect(temuan).toMatchObject({
      sourceKey: 'gizi-inspeksi:21:slhs',
      site: 'Site A',
      tanggal: '2026-12-01',
      objekId: 'slhs',
      objekNama: 'Sertifikat Laik Higiene Sanitasi Jasaboga (SLHS)',
      lokasi: 'Katering Sehat / Kantin Utama',
      status: 'open',
    });
    expect(temuan.deskripsi).toContain('tidak sesuai standar');
  });

  it('mempertahankan tiket PICA lama dan tidak menggandakannya per item', () => {
    const [temuan] = temuanGiziUntukPica([{
      id: 'legacy-id',
      site: 'Site B',
      tanggal: '2026-11-20',
      vendor: 'Vendor',
      nama_kantin: 'Kantin Selatan',
      jawaban: { slhs: 'tidak_sesuai' },
      pica_no: 'PICA-GIZI-001',
      pica_temuan: 'SLHS kedaluwarsa',
      pica_akar_masalah: 'Dokumen belum diperbarui',
      pica_tindakan: 'Perpanjang SLHS',
      pica_pic: 'Pengelola kantin',
      pica_due_date: '2026-12-10',
      pica_status: 'IN_PROGRESS',
    }]);

    expect(temuanGiziUntukPica([{
      id: 'legacy-id',
      jawaban: { slhs: 'tidak_sesuai' },
      pica_temuan: 'SLHS kedaluwarsa',
    }])).toHaveLength(1);
    expect(temuan).toMatchObject({
      sourceKey: 'gizi-legacy:legacy-id',
      objekNama: 'Vendor / Kantin Selatan',
      deskripsi: 'SLHS kedaluwarsa',
      kode: 'PICA-GIZI-001',
      picNama: 'Pengelola kantin',
      akarMasalah: 'Dokumen belum diperbarui',
      tindakan: 'Perpanjang SLHS',
      dueDate: '2026-12-10',
      status: 'in_progress',
    });
  });
});
