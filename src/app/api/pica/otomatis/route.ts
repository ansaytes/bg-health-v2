import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';
import {
  DEPARTEMEN_BAWAAN,
  JENIS_META,
  deskripsiTemuan,
  kunciPicaOtomatis,
  layakJadiPica,
  tenggatDariTingkat,
  tingkatDariStatus,
  tanggalISO,
  type TemuanMasuk,
} from '@/lib/inspeksi-program';
import { temuanGiziUntukPica, type InspeksiGiziPicaSource } from '@/lib/gizi-inspeksi';
import { temuanDariHasil, normalisasiNilai, nilaiInspeksi } from '@/lib/sanitasi-inspeksi';

export const dynamic = 'force-dynamic';

/**
 * POST /api/pica/otomatis — buat PICA dari temuan inspeksi.
 *
 * Sumber temuan (semuanya sudah ada, tidak perlu input ulang):
 *   p3k_site               status rusak / tidak_ada
 *   ambulans_site          status rusak / tidak_ada
 *   ergonomi_sarana_site   rusak > 0
 *   sarana_site            status rusak / tidak_ada
 *   sanitasi_inspeksi      item tidak_sesuai (kolom `temuan`) — sesi terakhir/site
 *   gizi_inspeksi_jasaboga item checklist tidak_sesuai — jenis `gizi_kerja`
 *
 * PERBAIKAN AUDIT
 *  • Temuan Higiene & Sanitasi kini menjadi PICA (sebelumnya hanya skor yang
 *    tersimpan dan tidak pernah ditindaklanjuti).
 *  • Temuan gizi kerja TIDAK lagi diberi jenis `sanitasi`; sebelumnya temuan
 *    kantin tercampur Higiene & Sanitasi sehingga departemen penanggung jawab
 *    (GA vs Logistik) salah alokasi.
 *
 * Akses: superuser, administrator, manager, pic (site sendiri).
 */
const ROLES = ['superuser', 'administrator', 'manager', 'pic'];

const PESAN_TABEL =
  'Data Higiene Industri belum tersedia. Hubungi administrator.';

const belumAda = (pesan: string) => /42P01|PGRST205|does not exist|schema cache/i.test(pesan);

interface SumberTemuan {
  tabel: string;
  jenis: string;
  /** Nama objek diambil dari relasi katalog bila ada. */
  katalog?: { tabel: string; kolomNama: string };
  kolomLokasi?: string;
  /** Kunci objek untuk `objek_id` (mis. gabungan unit+katalog). */
  idDari: (row: Record<string, unknown>) => string;
  namaDari: (row: Record<string, unknown>, katalog: Map<string, string>) => string;
}

const SUMBER: SumberTemuan[] = [
  {
    tabel: 'p3k_site',
    jenis: 'p3k',
    katalog: { tabel: 'p3k_katalog', kolomNama: 'nama' },
    kolomLokasi: 'lokasi',
    idDari: r => String(r.katalog_id ?? ''),
    namaDari: (r, kat) => kat.get(String(r.katalog_id)) ?? 'Item P3K',
  },
  {
    tabel: 'ambulans_site',
    jenis: 'ambulans',
    katalog: { tabel: 'ambulans_katalog', kolomNama: 'nama' },
    kolomLokasi: 'unit',
    idDari: r => String(r.katalog_id ?? ''),
    namaDari: (r, kat) => kat.get(String(r.katalog_id)) ?? 'Item ambulans',
  },
  {
    tabel: 'ergonomi_sarana_site',
    jenis: 'ergonomi',
    katalog: { tabel: 'ergonomi_sarana_katalog', kolomNama: 'nama' },
    idDari: r => String(r.katalog_id ?? ''),
    namaDari: (r, kat) => kat.get(String(r.katalog_id)) ?? 'Sarana ergonomi',
  },
  {
    tabel: 'sarana_site',
    jenis: 'sarana_klinik',
    katalog: { tabel: 'sarana_katalog', kolomNama: 'nama' },
    idDari: r => String(r.katalog_id ?? ''),
    namaDari: (r, kat) => kat.get(String(r.katalog_id)) ?? 'Sarana klinik',
  },
];

type TemuanPicaOtomatis = TemuanMasuk & {
  tingkat: string;
  sourceKey?: string;
  kode?: string | null;
  deskripsi?: string;
  pic_nama?: string | null;
  akar_masalah?: string | null;
  tindakan?: string | null;
  due_date?: string | null;
  tanggal_dibuat?: string | null;
  statusPica?: string;
};

async function loadGiziInspections(siteFilter: string) {
  let query = adminClient()
    .from('gizi_inspeksi_jasaboga')
    .select('*')
    .order('tanggal', { ascending: false })
    .limit(5000);
  if (siteFilter) query = query.eq('site', siteFilter);

  const { data, error } = await query;
  if (error && !belumAda(error.message)) {
    return { rows: [] as InspeksiGiziPicaSource[], error: error.message };
  }
  return {
    rows: (data ?? []) as unknown as InspeksiGiziPicaSource[],
    error: null,
  };
}

/** Tingkat temuan sanitasi: air & toilet = kritis (higiene dasar), lainnya mayor. */
function tingkatSanitasi(kategori: string): string {
  return kategori === 'air_minum' || kategori === 'toilet' ? 'kritis' : 'mayor';
}

/**
 * Temuan Higiene & Sanitasi — dibaca dari kolom `temuan` sesi TERAKHIR per site.
 * Sesi lama yang sudah diperbaiki tidak boleh menghasilkan PICA baru terus-menerus.
 */
async function loadTemuanSanitasi(siteFilter: string): Promise<{
  temuan: TemuanPicaOtomatis[];
  error: string | null;
}> {
  const client = adminClient();
  let q = client
    .from('sanitasi_inspeksi')
    .select('id,site,tanggal,ringkasan,temuan,nilai')
    .order('tanggal', { ascending: false })
    .limit(500);
  if (siteFilter) q = q.eq('site', siteFilter);

  const { data, error } = await q;
  if (error) {
    // Tabel/kolom belum dimigrasi → sanitasi dilewati, sumber lain tetap jalan.
    return { temuan: [], error: /column|PGRST204|42703/i.test(error.message) ? null : belumAda(error.message) ? null : error.message };
  }

  type Baris = Record<string, unknown>;
  const rows = (data ?? []) as unknown as Baris[];

  // Sesi terakhir per site.
  const terakhir = new Map<string, Baris>();
  for (const r of rows) {
    const k = String(r.site ?? '').toLowerCase();
    const cur = terakhir.get(k);
    if (!cur || String(r.tanggal ?? '') > String(cur.tanggal ?? '')) terakhir.set(k, r);
  }

  const hasil: TemuanPicaOtomatis[] = [];
  for (const r of terakhir.values()) {
    const site = String(r.site ?? '').trim() || null;
    const tgl = String(r.tanggal ?? '').slice(0, 10);
    let daftar = Array.isArray(r.temuan) ? (r.temuan as Record<string, unknown>[]) : [];
    // Data lama (sebelum migrasi) belum punya kolom temuan → turunkan dari nilai.
    if (!daftar.length && r.nilai && typeof r.nilai === 'object') {
      const nilai = normalisasiNilai(r.nilai as Record<string, unknown>);
      const { items } = nilaiInspeksi(nilai);
      daftar = temuanDariHasil(items) as unknown as Record<string, unknown>[];
    }
    for (const t of daftar) {
      const kategori = String(t.kategori ?? '');
      hasil.push({
        jenis: 'sanitasi',
        site,
        objek_id: String(t.key ?? ''),
        objek_nama: String(t.label ?? t.key ?? 'Temuan sanitasi'),
        lokasi: site,
        status: 'tidak_sesuai',
        catatan: String(t.keterangan ?? ''),
        tingkat: tingkatSanitasi(kategori),
        // Kunci stabil: key item + tanggal sesi, agar inspeksi berikutnya
        // menghasilkan PICA baru (temuan berulang terdeteksi).
        sourceKey: `sanitasi:${r.id}:${String(t.key ?? '')}`,
        deskripsi: `${String(t.label ?? t.key)} tidak sesuai${site ? ` di ${site}` : ''}: ${String(t.keterangan ?? '')} (${String(t.sumber ?? 'STD/005')})`,
        tanggal_dibuat: tgl || undefined,
      });
    }
  }
  return { temuan: hasil, error: null };
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const picSite = caller.role === 'pic' ? (caller.site ?? null) : null;
  const siteFilter = picSite || String(body?.site ?? '').trim();
  const jenisFilter = Array.isArray(body?.jenis) && body.jenis.length ? body.jenis as string[] : null;

  const client = adminClient();
  const sekarang = new Date();
  const hariIni = tanggalISO(sekarang);

  //  Kumpulkan temuan dari semua sumber
  const temuan: TemuanPicaOtomatis[] = [];

  for (const sumber of SUMBER) {
    if (jenisFilter && !jenisFilter.includes(sumber.jenis)) continue;

    let q = client.from(sumber.tabel).select('*');
    if (siteFilter) q = q.eq('site', siteFilter);
    const { data: rows, error } = await q;
    if (error) continue; // tabel belum ada → lewati sumber ini
    if (!rows?.length) continue;

    // Nama katalog untuk semua baris sekaligus (hindari query per baris).
    // Nama tabel & kolom dipilih dinamis, sehingga tipenya dibaca sebagai
    // Record — Supabase tidak bisa menyimpulkan bentuk generiknya.
    const katalog = new Map<string, string>();
    const infoKatalog = sumber.katalog;
    if (infoKatalog) {
      // `select('*')`: daftar kolom dinamis tidak bisa di-parse tipe Supabase.
      const { data: kat } = await client.from(infoKatalog.tabel).select('*');
      for (const k of ((kat ?? []) as unknown as Record<string, unknown>[])) {
        katalog.set(String(k.id), String(k[infoKatalog.kolomNama] ?? ''));
      }
    }

    for (const r of rows as unknown as Record<string, unknown>[]) {
      // Ergonomi memakai hitungan unit, bukan status per item.
      const status = sumber.jenis === 'ergonomi'
        ? (Number(r.rusak ?? 0) > 0 ? 'rusak' : 'ada')
        : String(r.status ?? 'tidak_ada');

      const objekNama = sumber.namaDari(r, katalog);
      const lokasi = sumber.kolomLokasi ? String(r[sumber.kolomLokasi] ?? '').trim() || null : null;
      const catatan = sumber.jenis === 'ergonomi' && Number(r.rusak ?? 0) > 0
        ? `${Number(r.rusak)} unit rusak dari ${Number(r.jumlah ?? 0)}`
        : String(r.catatan ?? '').trim() || null;

      const t: TemuanMasuk & { tingkat: string } = {
        jenis: sumber.jenis,
        site: String(r.site ?? '').trim() || null,
        objek_id: sumber.idDari(r),
        objek_nama: objekNama,
        lokasi,
        status,
        catatan,
        tingkat: tingkatDariStatus(status),
      };
      if (layakJadiPica(t)) temuan.push(t);
    }
  }

  //  Higiene & Sanitasi — temuan checklist per item (STD/005)
  if (!jenisFilter || jenisFilter.includes('sanitasi')) {
    const { temuan: temuanSanitasi, error } = await loadTemuanSanitasi(siteFilter);
    if (error) {
      console.error('[pica/otomatis] Gagal membaca temuan sanitasi', error);
      return NextResponse.json({ error: 'Gagal membaca temuan inspeksi sanitasi.' }, { status: 500 });
    }
    temuan.push(...temuanSanitasi);
  }

  //  Gizi Kerja — jenis sendiri, bukan 'sanitasi'
  if (!jenisFilter || jenisFilter.includes('gizi_kerja')) {
    const { rows, error } = await loadGiziInspections(siteFilter);
    if (error) {
      console.error('[pica/otomatis] Gagal membaca inspeksi jasaboga', error);
      return NextResponse.json({ error: 'Gagal membaca checklist inspeksi jasaboga.' }, { status: 500 });
    }

    temuan.push(...temuanGiziUntukPica(rows).map(t => ({
      jenis: 'gizi_kerja',
      site: t.site,
      objek_id: t.objekId,
      objek_nama: t.objekNama,
      lokasi: t.lokasi,
      status: 'tidak_sesuai',
      catatan: null,
      tingkat: 'mayor',
      sourceKey: t.sourceKey,
      kode: t.kode,
      deskripsi: t.deskripsi,
      pic_nama: t.picNama,
      akar_masalah: t.akarMasalah,
      tindakan: t.tindakan,
      due_date: t.dueDate,
      tanggal_dibuat: t.tanggal,
      statusPica: t.status,
    })));
  }

  if (temuan.length === 0) {
    return NextResponse.json({ success: true, dibuat: 0, dilewati: 0, pesan: 'Tidak ada temuan baru.' });
  }

  //  Lewati temuan yang sudah punya PICA (belum closed/dismissed)
  let qPica = client.from('pica').select('id,kunci_berulang,kunci_sumber,site,status');
  if (siteFilter) qPica = qPica.eq('site', siteFilter);
  const { data: picaAda, error: picaError } = await qPica;
  if (picaError) {
    if (belumAda(String(picaError.message ?? ''))) {
      return NextResponse.json({ error: PESAN_TABEL }, { status: 500 });
    }
    return NextResponse.json({ error: 'Gagal membaca PICA yang sudah ada.' }, { status: 500 });
  }

  // Kunci = kunci_berulang|site. PICA yang sudah closed TIDAK memblokir —
  // temuan yang muncul lagi setelah diperbaiki adalah temuan BARU (dan itulah
  // yang membuat "berulang" terdeteksi).
  const kunciAktif = new Set(
    (picaAda ?? [])
      .filter(p => !['closed', 'dismissed'].includes(String(p.status ?? '').toLowerCase()))
      .map(p => `${p.kunci_berulang ?? ''}|${String(p.site ?? '').toLowerCase()}`),
  );
  const kunciSumberAda = new Set(
    (picaAda ?? []).map(p => String(p.kunci_sumber ?? '')).filter(Boolean),
  );
  const kunciBaru = new Set(kunciAktif);

  const baris = temuan
    .filter(t => {
      const kunci = `${kunciPicaOtomatis(t)}|${String(t.site ?? '').toLowerCase()}`;
      const sourceKey = t.sourceKey ?? `${kunciPicaOtomatis(t)}|${String(t.site ?? '').toLowerCase()}|${hariIni}`;
      if (kunciSumberAda.has(sourceKey)) return false;
      const legacyGizi = sourceKey.startsWith('gizi-legacy:');
      const closed = ['closed', 'dismissed'].includes(String(t.statusPica ?? '').toLowerCase());
      if (!legacyGizi && !closed && kunciBaru.has(kunci)) return false;
      if ((sourceKey.startsWith('gizi-inspeksi:') || sourceKey.startsWith('sanitasi:')) && !closed) kunciBaru.add(kunci);
      return true;
    })
    .map(t => {
      const kunci = kunciPicaOtomatis(t);
      const tanggalDibuat = t.tanggal_dibuat || hariIni;
      return {
        // Map ke kolom FORM-039.
        sumber: 'inspeksi',
        jenis_inspeksi: t.jenis,
        site: t.site,
        objek_id: t.objek_id,
        objek_nama: t.objek_nama,
        lokasi: t.lokasi,
        deskripsi: t.deskripsi || deskripsiTemuan(t),
        tingkat: t.tingkat,
        departemen: DEPARTEMEN_BAWAAN[t.jenis] ?? null,
        inisiator: caller.userId ?? null,
        jenis_pica: JENIS_META[t.jenis as keyof typeof JENIS_META]?.label ?? t.jenis,
        tanggal_dibuat: tanggalDibuat,
        due_date: t.due_date || tenggatDariTingkat(t.tingkat, new Date(`${tanggalDibuat}T00:00:00`)),
        status: t.statusPica ?? 'open',
        kode: t.kode ?? null,
        pic_nama: t.pic_nama ?? null,
        akar_masalah: t.akar_masalah ?? null,
        tindakan: t.tindakan ?? null,
        kunci_berulang: kunci,
        // Sumber lama memakai ID inspeksi, temuan baru memakai ID item checklist.
        // Unique index mencegah impor ulang untuk sumber yang sama.
        kunci_sumber: t.sourceKey ?? `${kunci}|${String(t.site ?? '').toLowerCase()}|${hariIni}`,
        auto_dibuat: true,
      };
    });

  if (baris.length === 0) {
    return NextResponse.json({
      success: true,
      dibuat: 0,
      dilewati: temuan.length,
      pesan: 'Semua temuan sudah tercatat atau memiliki PICA aktif.',
    });
  }

  const { error } = await client.from('pica').insert(baris);
  if (error) {
    if (belumAda(String(error.message ?? ''))) {
      return NextResponse.json({ error: PESAN_TABEL }, { status: 500 });
    }
    console.error('[pica/otomatis]', error);
    return NextResponse.json({ error: 'Gagal membuat PICA otomatis.' }, { status: 500 });
  }

  return NextResponse.json({
    success: true,
    dibuat: baris.length,
    dilewati: temuan.length - baris.length,
    pesan: `${baris.length} PICA dibuat dari temuan inspeksi.`,
  });
}

/**
 * GET — pratinjau: berapa temuan yang AKAN menjadi PICA, tanpa menulis apa pun.
 * Berguna untuk tombol "Buat PICA dari temuan" agar angkanya terlihat dulu.
 */
export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const picSite = caller.role === 'pic' ? (caller.site ?? null) : null;
  const siteFilter = picSite || req.nextUrl.searchParams.get('site')?.trim() || '';
  const client = adminClient();

  const hasil: { jenis: string; label: string; jumlah: number }[] = [];
  for (const sumber of SUMBER) {
    let q = client.from(sumber.tabel).select('*').limit(5000);
    if (siteFilter) q = q.eq('site', siteFilter);
    const { data } = await q;
    if (!data?.length) continue;

    const n = sumber.jenis === 'ergonomi'
      ? (data as unknown as Record<string, unknown>[]).filter(r => Number(r.rusak ?? 0) > 0).length
      : (data as unknown as Record<string, unknown>[]).filter(r =>
        layakJadiPica({ ...(r as unknown as TemuanMasuk), jenis: sumber.jenis, status: String(r.status ?? '') })).length;

    if (n > 0) {
      hasil.push({
        jenis: sumber.jenis,
        label: JENIS_META[sumber.jenis as keyof typeof JENIS_META]?.label ?? sumber.jenis,
        jumlah: n,
      });
    }
  }

  const sanitasi = await loadTemuanSanitasi(siteFilter);
  if (sanitasi.temuan.length > 0) {
    hasil.push({
      jenis: 'sanitasi',
      label: JENIS_META.sanitasi.label,
      jumlah: sanitasi.temuan.length,
    });
  }

  const { rows: giziRows, error: giziError } = await loadGiziInspections(siteFilter);
  if (giziError) {
    console.error('[pica/otomatis] Gagal membaca inspeksi jasaboga', giziError);
    return NextResponse.json({ error: 'Gagal membaca checklist inspeksi jasaboga.' }, { status: 500 });
  }
  const giziCount = temuanGiziUntukPica(giziRows).length;
  if (giziCount > 0) {
    hasil.push({
      jenis: 'gizi_kerja',
      label: JENIS_META.gizi_kerja.label,
      jumlah: giziCount,
    });
  }

  return NextResponse.json({
    success: true,
    total: hasil.reduce((a, h) => a + h.jumlah, 0),
    perJenis: hasil,
  });
}
