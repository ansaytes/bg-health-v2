import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';
import {
  ITEM_INSPEKSI,
  KATEGORI_LABEL,
  normalisasiNilai,
  nilaiInspeksi,
  temuanDariHasil,
  type KategoriInspeksi,
  type NilaiItem,
} from '@/lib/sanitasi-inspeksi';

export const dynamic = 'force-dynamic';

/**
 * /api/sanitasi — Inspeksi Higiene & Sanitasi Fasilitas (STD/005 Rev.001)
 *
 * GET  ?site=<site>            — riwayat inspeksi terbaru per (site, tanggal)
 * GET  ?site=<site>&id=<uuid>  — detail satu inspeksi
 * GET  ?template=1             — daftar item checklist
 * GET  ?temuan=1&site=<site>   — SEMUA item tidak sesuai (untuk PICA otomatis)
 * POST /api/sanitasi           — simpan satu sesi inspeksi
 *
 * PERBAIKAN AUDIT:
 *  • Kolom `temuan` menyimpan item tidak sesuai beserta pasal acuan, sehingga
 *    temuan sanitasi dapat ditindaklanjuti sebagai PICA (ISO 45001 10.2).
 *  • Status `NA` tidak lagi dihitung sebagai pelanggaran.
 *  • Inspeksi ulang pada (site, tanggal) yang sama tidak menghapus bukti lama:
 *    isi sebelumnya diarsipkan ke sanitasi_inspeksi_audit dan `revisi_ke`
 *    dinaikkan.
 *  • Rasio toilet dinilai terhadap pekerja PER SATU WAKTU KERJA (shift).
 */
const ROLES_BACA = ['superuser', 'administrator', 'pic', 'manager'];
const ROLES_TULIS = ['superuser', 'administrator', 'pic'];

const belumAda = (pesan: string) =>
  /does not exist|Could not find the table|schema cache|PGRST204|PGRST205|42P01/i.test(pesan);

/** Kolom dasar yang pasti ada sejak migrasi awal. */
const KOLOM_DASAR = 'id,site,tanggal,inspektur,ringkasan,catatan,created_at';
/** Kolom tambahan yang ditambahkan oleh skrip migrasi audit. */
const KOLOM_AUDIT = 'temuan,jumlah_pekerja_pria,jumlah_pekerja_wanita,jumlah_pekerja_satu_waktu,kategori_site,revisi_ke';

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_BACA.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  if (req.nextUrl.searchParams.get('template') === '1') {
    return NextResponse.json({
      success: true,
      items: ITEM_INSPEKSI,
      kategori: KATEGORI_LABEL,
      // Daftar status bernilai yang sah — dipakai form agar tidak ada status liar.
      statusNilai: ['SESUAI', 'TIDAK_SESUAI', 'TIDAK_ADA', 'NA'],
    });
  }

  const client = adminClient();
  const siteParam = req.nextUrl.searchParams.get('site')?.trim() || '';
  if (caller.role === 'pic' && !caller.site) {
    return NextResponse.json({ error: 'Site PIC belum ditetapkan.' }, { status: 403 });
  }
  if (caller.role === 'pic' && siteParam && siteParam.toLowerCase() !== caller.site!.toLowerCase()) {
    return NextResponse.json({ error: 'PIC hanya dapat melihat site sendiri.' }, { status: 403 });
  }
  const site = caller.role === 'pic' ? caller.site! : siteParam || null;
  const id = req.nextUrl.searchParams.get('id')?.trim();
  const mintaTemuan = req.nextUrl.searchParams.get('temuan') === '1';

  if (id) {
    const { data, error } = await client.from('sanitasi_inspeksi').select('*').eq('id', id).maybeSingle();
    if (error) return NextResponse.json({ error: 'Gagal membaca inspeksi.' }, { status: 500 });
    if (!data) return NextResponse.json({ error: 'Inspeksi tidak ditemukan' }, { status: 404 });
    if (caller.role === 'pic' && String(data.site ?? '').toLowerCase() !== caller.site!.toLowerCase()) {
      return NextResponse.json({ error: 'PIC hanya dapat melihat site sendiri.' }, { status: 403 });
    }
    return NextResponse.json({ success: true, inspeksi: data });
  }

  /* ── Mode temuan: seluruh item tidak sesuai lintas sesi ───────────────── */
  if (mintaTemuan) {
    let q = client
      .from('sanitasi_inspeksi')
      .select(`${KOLOM_DASAR},temuan`)
      .order('tanggal', { ascending: false })
      .limit(500);
    if (site) q = q.eq('site', site);
    const { data, error } = await q;
    if (error) {
      if (belumAda(error.message)) {
        return NextResponse.json({ success: true, data: [], tabelSiap: false, catatan: 'Tabel sanitasi_inspeksi belum dibuat.' });
      }
      return NextResponse.json({ error: 'Gagal membaca temuan inspeksi.' }, { status: 500 });
    }

    type Baris = Record<string, unknown>;
    const rows = (data ?? []) as unknown as Baris[];
    // Sesi terakhir per (site) — temuan lama yang sudah diperbaiki tidak boleh
    // terus menerus menghasilkan PICA baru.
    const terakhirPerSite = new Map<string, string>();
    for (const r of rows) {
      const k = String(r.site ?? '').toLowerCase();
      const tgl = String(r.tanggal ?? '').slice(0, 10);
      if (!terakhirPerSite.has(k) || tgl > (terakhirPerSite.get(k) ?? '')) terakhirPerSite.set(k, tgl);
    }

    const temuan: {
      inspeksiId: string;
      site: string | null;
      tanggal: string;
      key: string;
      label: string;
      kategori: string;
      keterangan: string;
      sumber: string;
    }[] = [];

    for (const r of rows) {
      const tgl = String(r.tanggal ?? '').slice(0, 10);
      const kSite = String(r.site ?? '').toLowerCase();
      if ((terakhirPerSite.get(kSite) ?? '') !== tgl) continue;
      const daftar = Array.isArray(r.temuan) ? (r.temuan as Record<string, unknown>[]) : [];
      for (const t of daftar) {
        temuan.push({
          inspeksiId: String(r.id),
          site: r.site ? String(r.site) : null,
          tanggal: tgl,
          key: String(t.key ?? ''),
          label: String(t.label ?? t.key ?? 'Temuan sanitasi'),
          kategori: String(t.kategori ?? ''),
          keterangan: String(t.keterangan ?? ''),
          sumber: String(t.sumber ?? ''),
        });
      }
    }

    return NextResponse.json({ success: true, data: temuan, tabelSiap: true });
  }

  /* ── Riwayat: coba kolom audit lengkap, mundur ke kolom dasar ─────────── */
  const ambilRiwayat = async (kolom: string) => {
    let q = client
      .from('sanitasi_inspeksi')
      .select(kolom)
      .order('tanggal', { ascending: false })
      .limit(100);
    if (site) q = q.eq('site', site);
    return q;
  };

  let { data, error } = await ambilRiwayat(`${KOLOM_DASAR},${KOLOM_AUDIT}`);
  if (error && /column|PGRST204|42703/i.test(error.message)) {
    ({ data, error } = await ambilRiwayat(KOLOM_DASAR));
  }

  if (error) {
    if (belumAda(error.message)) {
      return NextResponse.json({
        success: true, data: [], tabelSiap: false,
        catatan: 'Tabel sanitasi_inspeksi belum tersedia di database.',
      });
    }
    return NextResponse.json({ error: 'Gagal membaca riwayat inspeksi.' }, { status: 500 });
  }

  return NextResponse.json({ success: true, data: data ?? [], tabelSiap: true, site });
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Hanya QSHE Medic / PIC yang dapat menyimpan inspeksi' }, { status: 403 });
  }

  const parsedBody: unknown = await req.json().catch(() => null);
  if (!parsedBody || typeof parsedBody !== 'object' || Array.isArray(parsedBody)) {
    return NextResponse.json({ error: 'Body permintaan tidak valid.' }, { status: 400 });
  }
  const body = parsedBody as Record<string, unknown>;
  const site = String(body.site ?? '').trim();
  const tanggal = String(body.tanggal ?? '').slice(0, 10);
  if (!site || !tanggal) {
    return NextResponse.json({ error: 'site dan tanggal wajib diisi' }, { status: 400 });
  }
  if (caller.role === 'pic' && (!caller.site || caller.site.toLowerCase() !== site.toLowerCase())) {
    return NextResponse.json({ error: 'PIC hanya dapat mengisi inspeksi site sendiri' }, { status: 403 });
  }

  const nilai = normalisasiNilai((body.nilai && typeof body.nilai === 'object' ? body.nilai : {}) as Record<string, unknown>);
  const pekerjaSatuWaktu = {
    pria: body.jumlah_pekerja_pria_satu_waktu === '' || body.jumlah_pekerja_pria_satu_waktu == null
      ? null : Number(body.jumlah_pekerja_pria_satu_waktu),
    wanita: body.jumlah_pekerja_wanita_satu_waktu === '' || body.jumlah_pekerja_wanita_satu_waktu == null
      ? null : Number(body.jumlah_pekerja_wanita_satu_waktu),
  };
  const hasil = nilaiInspeksi(nilai, { pekerjaSatuWaktu });
  const temuan = temuanDariHasil(hasil.items);

  const client = adminClient();

  // Arsipkan versi sebelumnya bila sesi (site, tanggal) sudah ada.
  const { data: lama } = await client
    .from('sanitasi_inspeksi')
    .select('id,nilai,ringkasan,temuan,revisi_ke')
    .eq('site', site)
    .eq('tanggal', tanggal)
    .maybeSingle();

  const revisiKe = lama ? Number(lama.revisi_ke ?? 1) + 1 : 1;

  const payload: Record<string, unknown> = {
    site,
    tanggal,
    inspektur: body.inspektur || null,
    nilai,
    ringkasan: hasil.ringkasan,
    temuan,
    jumlah_pekerja_pria: pekerjaSatuWaktu.pria,
    jumlah_pekerja_wanita: pekerjaSatuWaktu.wanita,
    jumlah_pekerja_satu_waktu: (pekerjaSatuWaktu.pria ?? 0) + (pekerjaSatuWaktu.wanita ?? 0) || null,
    kategori_site: String(body.kategori_site ?? '').trim() || null,
    revisi_ke: revisiKe,
    revisi_dari: lama?.id ?? null,
    nilai_versi_lama: lama?.nilai ?? null,
    ringkasan_versi_lama: lama?.ringkasan ?? null,
    catatan: body.catatan || null,
    created_by: caller.userId,
    updated_at: new Date().toISOString(),
  };

  let { error } = await client
    .from('sanitasi_inspeksi')
    .upsert(payload, { onConflict: 'site,tanggal' });

  // Fallback: kolom audit belum dimigrasi → simpan data inti dulu agar
  // inspeksi tetap tercatat, bukan gagal total.
  if (error && /column|PGRST204|42703/i.test(error.message)) {
    const inti: Record<string, unknown> = {
      site, tanggal, inspektur: body.inspektur || null,
      nilai, ringkasan: hasil.ringkasan,
      catatan: body.catatan || null,
      created_by: caller.userId,
      updated_at: new Date().toISOString(),
    };
    ({ error } = await client.from('sanitasi_inspeksi').upsert(inti, { onConflict: 'site,tanggal' }));
  }

  if (error) {
    console.error('[Sanitasi] Failed to save inspection:', error.code);
    return NextResponse.json({ error: 'Gagal menyimpan inspeksi.' }, { status: 500 });
  }

  // Jejak revisi — kegagalan audit trail tidak membatalkan penyimpanan.
  if (lama?.id) {
    await client.from('sanitasi_inspeksi_audit').insert({
      inspeksi_id: lama.id,
      action: 'REVISI',
      actor: caller.fullName || caller.username || caller.userId,
      nilai_lama: lama.nilai ?? null,
      ringkasan_lama: lama.ringkasan ?? null,
      temuan_lama: lama.temuan ?? null,
    });
  }

  return NextResponse.json({
    success: true,
    ringkasan: hasil.ringkasan,
    items: hasil.items,
    temuan,
    revisi_ke: revisiKe,
  });
}

/** Tipe bantu untuk konsumen (dashboard) agar kategori tetap konsisten. */
export type SanitasiKategori = KategoriInspeksi;
export type SanitasiNilai = NilaiItem;
