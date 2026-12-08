import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';
import { paketMcuDariHra, type HazardRingkas } from '@/lib/mcu-paket-hra';

export const dynamic = 'force-dynamic';

/**
 * /api/mcu/paket-hra?jabatan=<jabatan>&site=<site>
 *
 * Menentukan paket MCU Spesifik dari HRA (FORM/069) untuk satu jabatan.
 *
 * DASAR: ISO 45001 8.1.2 (pengawasan kesehatan mengikuti identifikasi bahaya)
 * dan Permenaker 5/2018 Pasal 12 (pemeriksaan kesehatan disesuaikan faktor
 * risiko kerja).
 *
 * BALASAN
 *   paket        : daftar nama pemeriksaan
 *   pemeriksaan  : nama + alasan (audit trail)
 *   sumber       : HRA | DEFAULT
 *   risikoTertinggi / kategoriRisiko
 *
 * Bila tabel HRA belum ada atau jabatan belum terpetakan, dikembalikan paket
 * DEFAULT dengan `sumber: 'DEFAULT'` — pemanggil (Surat Pengantar) tetap bisa
 * melanjutkan dan pengguna dapat menambahkan pemeriksaan secara manual.
 */
const ROLES = ['superuser', 'administrator', 'hc', 'pic', 'manager'];

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const p = req.nextUrl.searchParams;
  const jabatan = p.get('jabatan')?.trim() || '';
  const site = p.get('site')?.trim() || '';

  if (!jabatan) {
    return NextResponse.json({ error: 'Parameter jabatan wajib diisi.' }, { status: 400 });
  }

  const client = adminClient();
  const hazards: HazardRingkas[] = [];

  // 1. Bahaya dari HRA yang terkait jabatan (cocok persis atau sebagian).
  let q = client
    .from('hra_hazards')
    .select('jenis_pekerjaan,jenis_hazard,sumber_hazard,init_r,res_r,hra_assessments(lokasi_kerja,divisi_departemen)')
    .ilike('jenis_pekerjaan', `%${jabatan}%`)
    .limit(200);
  const { data, error } = await q;

  if (!error && data) {
    for (const r of data as unknown as Record<string, unknown>[]) {
      const assess = (r.hra_assessments ?? {}) as Record<string, unknown>;
      if (site && assess.lokasi_kerja && String(assess.lokasi_kerja).toLowerCase() !== site.toLowerCase()) continue;
      hazards.push({
        jenis_pekerjaan: r.jenis_pekerjaan ? String(r.jenis_pekerjaan) : null,
        jenis_hazard: r.jenis_hazard ? String(r.jenis_hazard) : null,
        sumber_hazard: r.sumber_hazard ? String(r.sumber_hazard) : null,
        init_r: r.init_r == null ? null : Number(r.init_r),
        res_r: r.res_r == null ? null : Number(r.res_r),
      });
    }
  }

  // 2. Bila tidak ada entri persis, coba pemetaan jabatan (mapping) yang sudah
  //    menyimpan paket & kode hazard hasil analisis sebelumnya.
  if (!hazards.length) {
    const { data: map } = await client
      .from('hra_mapping_jabatan')
      .select('*')
      .ilike('jabatan', `%${jabatan}%`)
      .limit(5);

    const terpilih = (map ?? []).find((m: Record<string, unknown>) =>
      !site || !m.lokasi_kerja || String(m.lokasi_kerja).toLowerCase() === site.toLowerCase());
    if (terpilih && Array.isArray((terpilih as Record<string, unknown>).kode_hazard)) {
      const kode = ((terpilih as Record<string, unknown>).kode_hazard as string[]).join(' ');
      hazards.push({
        jenis_pekerjaan: jabatan,
        jenis_hazard: kode,
        sumber_hazard: (terpilih as Record<string, unknown>).dasar_pertimbangan
          ? String((terpilih as Record<string, unknown>).dasar_pertimbangan) : kode,
        init_r: (terpilih as Record<string, unknown>).nilai_r_tertinggi == null
          ? null : Number((terpilih as Record<string, unknown>).nilai_r_tertinggi),
        res_r: null,
      });
    }
  }

  const hasil = paketMcuDariHra(hazards);

  return NextResponse.json({
    success: true,
    jabatan,
    site: site || null,
    jumlahHazard: hazards.length,
    ...hasil,
  });
}
