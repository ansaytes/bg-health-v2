import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';
import {
  BEBAN_KERJA_LABEL,
  ISBB_AMBANG,
  NAB_GETARAN,
  hitungIsbb,
  nilaiGetaran,
  nilaiIsbb,
  nilaiKimia,
  type JenisHigiene,
  type NabKimia,
} from '@/lib/higiene-fisika-kimia';

export const dynamic = 'force-dynamic';

/**
 * /api/higiene — Pengukuran faktor fisika (ISBB/WBGT, getaran) dan kimia.
 *
 * GET  ?template=1                     ambang & master NAB (form)
 * GET  ?site=&jenis=ISBB|GETARAN|KIMIA daftar sesi + titik + hasil penilaian
 * GET  ?dashboard=1&site=              ringkasan untuk dashboard Higiene Industri
 * POST                                 simpan satu sesi pengukuran
 *
 * DASAR: Permenaker 5/2018 Lampiran I (fisika) & Lampiran II (kimia);
 * Permenkes 48/2016 Tabel 1 (asbes).
 *
 * AKSES
 *   Baca: superuser, administrator, manager, pic (site sendiri).
 *   Tulis: superuser, administrator, pic (site sendiri).
 */
const ROLES_BACA = ['superuser', 'administrator', 'manager', 'pic'];
const ROLES_TULIS = ['superuser', 'administrator', 'pic'];

const JENIS_VALID: JenisHigiene[] = ['ISBB', 'GETARAN', 'KIMIA'];

const belumAda = (pesan: string) =>
  /42P01|PGRST205|does not exist|schema cache|Could not find the table/i.test(pesan);

/** NAB bawaan bila tabel master belum dibuat — angka SAMA dengan seed migrasi. */
const NAB_FALLBACK: NabKimia[] = [
  { id: 'kimia_co', jenis: 'KIMIA', parameter: 'co', label: 'Karbon monoksida', min: null, max: 25, satuan: 'mg/m³', sumber: 'Permenaker 5/2018 Lampiran II' },
  { id: 'kimia_h2s', jenis: 'KIMIA', parameter: 'h2s', label: 'Hidrogen sulfida', min: null, max: 14, satuan: 'mg/m³', sumber: 'Permenaker 5/2018 Lampiran II' },
  { id: 'kimia_so2', jenis: 'KIMIA', parameter: 'so2', label: 'Sulfur dioksida', min: null, max: 5, satuan: 'mg/m³', sumber: 'Permenaker 5/2018 Lampiran II' },
  { id: 'kimia_no2', jenis: 'KIMIA', parameter: 'no2', label: 'Nitrogen dioksida', min: null, max: 3.8, satuan: 'mg/m³', sumber: 'Permenaker 5/2018 Lampiran II' },
  { id: 'kimia_silika', jenis: 'KIMIA', parameter: 'silika', label: 'Silika kristalin', min: null, max: 0.1, satuan: 'mg/m³', sumber: 'Permenaker 5/2018 Lampiran II' },
  { id: 'kimia_asbes', jenis: 'KIMIA', parameter: 'asbes', label: 'Serat asbes', min: null, max: 0.1, satuan: 'serat/ml', sumber: 'Permenkes 48/2016 Tabel 1' },
  { id: 'kimia_pb', jenis: 'KIMIA', parameter: 'pb', label: 'Timbal (Pb)', min: null, max: 0.05, satuan: 'mg/m³', sumber: 'Permenaker 5/2018 Lampiran II' },
  { id: 'kimia_benzena', jenis: 'KIMIA', parameter: 'benzena', label: 'Benzena', min: null, max: 0.5, satuan: 'ppm', sumber: 'Permenaker 5/2018 Lampiran II' },
];

async function muatNab(): Promise<NabKimia[]> {
  const { data, error } = await adminClient()
    .from('higiene_nab_master')
    .select('*')
    .eq('jenis', 'KIMIA')
    .eq('aktif', true)
    .order('urutan', { ascending: true });
  if (error || !data?.length) return NAB_FALLBACK;
  return (data as Record<string, unknown>[]).map((r) => ({
    id: String(r.id),
    jenis: 'KIMIA',
    parameter: String(r.parameter ?? ''),
    label: String(r.label ?? r.parameter ?? ''),
    min: r.min == null ? null : Number(r.min),
    max: r.max == null ? null : Number(r.max),
    satuan: String(r.satuan ?? ''),
    sumber: String(r.sumber ?? ''),
    catatan: r.catatan ? String(r.catatan) : undefined,
  }));
}

function angkaAtauNull(v: unknown): number | null {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_BACA.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  if (req.nextUrl.searchParams.get('template') === '1') {
    const nabKimia = await muatNab();
    return NextResponse.json({
      success: true,
      isbbAmbang: ISBB_AMBANG,
      bebanKerjaLabel: BEBAN_KERJA_LABEL,
      nabGetaran: NAB_GETARAN,
      nabKimia,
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
  const site = caller.role === 'pic' ? caller.site! : siteParam;
  const jenis = (req.nextUrl.searchParams.get('jenis')?.trim().toUpperCase() || '') as JenisHigiene | '';
  if (jenis && !JENIS_VALID.includes(jenis)) {
    return NextResponse.json({ error: 'Jenis tidak dikenal (ISBB/GETARAN/KIMIA).' }, { status: 400 });
  }

  let q = client
    .from('higiene_ukur')
    .select('*,higiene_ukur_titik(*)')
    .order('tanggal', { ascending: false })
    .limit(300);
  if (site) q = q.eq('site', site);
  if (jenis) q = q.eq('jenis', jenis);

  const { data, error } = await q;
  if (error) {
    if (belumAda(error.message)) {
      return NextResponse.json({
        success: true, tabelSiap: false, data: [], ringkasan: null,
        catatan: 'Tabel higiene_ukur belum tersedia di database.',
      });
    }
    return NextResponse.json({ error: 'Gagal membaca pengukuran higiene industri.' }, { status: 500 });
  }

  const nabKimia = await muatNab();
  const rows = (data ?? []) as unknown as Record<string, unknown>[];
  interface BarisDinilai extends Record<string, unknown> {
    hasilTitik: { kode: string; hasil: { status: string } }[];
    tidakMemenuhi: number;
    dinilaiCount: number;
  }
  const dinilai: BarisDinilai[] = rows.map((r) => {
    const titik = (Array.isArray(r.higiene_ukur_titik) ? r.higiene_ukur_titik : []) as Record<string, unknown>[];
    const hasilTitik: { kode: string; hasil: { status: string } }[] = titik.map((t) => {
      if (r.jenis === 'ISBB') {
        const isbb = t.isbb_c == null ? hitungIsbb({
          tdb: angkaAtauNull(t.tdb), tgb: angkaAtauNull(t.tgb), tg: angkaAtauNull(t.tg),
        }) : Number(t.isbb_c);
        const komp = (t.isbb_komponen ?? {}) as Record<string, unknown>;
        const isbbFinal = isbb ?? hitungIsbb({
          tdb: angkaAtauNull(komp.tdb), tgb: angkaAtauNull(komp.tgb), tg: angkaAtauNull(komp.tgbb),
          luarRuangan: Boolean(komp.luarRuangan),
        });
        return { kode: String(t.kode_titik ?? ''), hasil: nilaiIsbb(isbbFinal, t.beban_kerja as string | null) };
      }
      if (r.jenis === 'GETARAN') {
        return {
          kode: String(t.kode_titik ?? ''),
          hasil: nilaiGetaran(t.getaran_ms2 == null ? null : Number(t.getaran_ms2), t.getaran_konteks as string | null),
        };
      }
      return {
        kode: String(t.kode_titik ?? ''),
        hasil: nilaiKimia(String(t.parameter ?? ''), t.nilai == null ? null : Number(t.nilai), nabKimia),
      };
    });

    const tidakMemenuhi = hasilTitik.filter((x) => x.hasil.status === 'tidak-memenuhi').length;
    const dinilaiCount = hasilTitik.filter((x) => x.hasil.status !== 'tidak-dinilai').length;
    return { ...r, hasilTitik, tidakMemenuhi, dinilaiCount } as BarisDinilai;
  });

  // Ringkasan agregat per jenis
  const ringkasan = JENIS_VALID.map((j) => {
    const grup = dinilai.filter((r) => r.jenis === j);
    return {
      jenis: j,
      sesi: grup.length,
      totalTitik: grup.reduce((a, r) => a + r.hasilTitik.length, 0),
      memenuhi: grup.reduce((a, r) => a + r.hasilTitik.filter((t) => t.hasil.status === 'memenuhi').length, 0),
      tidakMemenuhi: grup.reduce((a, r) => a + r.tidakMemenuhi, 0),
      belumDinilai: grup.reduce((a, r) => a + r.hasilTitik.filter((t) => t.hasil.status === 'tidak-dinilai').length, 0),
    };
  });

  return NextResponse.json({ success: true, tabelSiap: true, data: dinilai, ringkasan, nabKimia });
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const site = String(body?.site ?? '').trim();
  const area = String(body?.area ?? '').trim();
  const jenis = String(body?.jenis ?? '').trim().toUpperCase() as JenisHigiene;
  const tanggal = String(body?.tanggal ?? '').slice(0, 10);

  if (!site || !area) return NextResponse.json({ error: 'Site dan area wajib diisi.' }, { status: 400 });
  if (!JENIS_VALID.includes(jenis)) return NextResponse.json({ error: 'Jenis tidak dikenal.' }, { status: 400 });
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) return NextResponse.json({ error: 'Tanggal pengukuran wajib diisi.' }, { status: 400 });
  if (caller.role === 'pic' && (!caller.site || caller.site.toLowerCase() !== site.toLowerCase())) {
    return NextResponse.json({ error: 'PIC hanya dapat mengisi site sendiri.' }, { status: 403 });
  }

  const titik: Record<string, unknown>[] = Array.isArray(body?.titik) ? body.titik : [];
  if (!titik.length) return NextResponse.json({ error: 'Minimal satu titik ukur.' }, { status: 400 });

  for (const t of titik) {
    const kode = String(t.kodeTitik ?? t.kode_titik ?? '').trim();
    if (!kode) return NextResponse.json({ error: 'Kode titik wajib diisi.' }, { status: 400 });
    if (jenis === 'ISBB') {
      const isbb = angkaAtauNull(t.isbb);
      const komp = {
        tdb: angkaAtauNull(t.tdb), tgb: angkaAtauNull(t.tgb), tgbb: angkaAtauNull(t.tgbb),
        luarRuangan: Boolean(t.luarRuangan),
      };
      if (isbb === null && (komp.tgb === null || komp.tgbb === null)) {
        return NextResponse.json({ error: `Titik ${kode}: isi TGB & TG, atau ISBB langsung.` }, { status: 400 });
      }
      const beban = String(t.bebanKerja ?? '').trim();
      if (!beban || !(beban in ISBB_AMBANG)) {
        return NextResponse.json({ error: `Titik ${kode}: beban kerja wajib ditetapkan (ringan/sedang/berat/sangat_berat).` }, { status: 400 });
      }
    }
    if (jenis === 'GETARAN') {
      const v = angkaAtauNull(t.getaran);
      if (v === null || v < 0) return NextResponse.json({ error: `Titik ${kode}: nilai getaran tidak valid.` }, { status: 400 });
    }
    if (jenis === 'KIMIA') {
      const p = String(t.parameter ?? '').trim();
      const v = angkaAtauNull(t.nilai);
      if (!p) return NextResponse.json({ error: `Titik ${kode}: parameter bahan kimia wajib dipilih.` }, { status: 400 });
      if (v === null) return NextResponse.json({ error: `Titik ${kode}: nilai kadar wajib diisi.` }, { status: 400 });
    }
  }

  const client = adminClient();
  const { data: sesi, error } = await client
    .from('higiene_ukur')
    .upsert({
      site,
      area,
      jenis,
      tanggal,
      pengukur: String(body?.pengukur ?? '').trim() || null,
      shift: String(body?.shift ?? '').trim() || null,
      alat: String(body?.alat ?? '').trim() || null,
      nomor_kalibrasi: String(body?.nomorKalibrasi ?? '').trim() || null,
      tanggal_kalibrasi: String(body?.tanggalKalibrasi ?? '').slice(0, 10) || null,
      status_verifikasi: String(body?.statusVerifikasi ?? 'FINAL').toUpperCase() === 'DRAFT' ? 'DRAFT' : 'FINAL',
      catatan: String(body?.catatan ?? '').trim() || null,
      created_by: caller.fullName || caller.username || caller.userId,
      updated_at: new Date().toISOString(),
    }, { onConflict: 'site,area,jenis,tanggal' })
    .select('id')
    .single();

  if (error) {
    if (belumAda(error.message)) {
      return NextResponse.json({
        error: 'Tabel higiene_ukur belum tersedia di database.',
      }, { status: 500 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  const sesiId = String(sesi.id);
  await client.from('higiene_ukur_titik').delete().eq('ukur_id', sesiId);

  const baris = titik.map((t) => ({
    ukur_id: sesiId,
    kode_titik: String(t.kodeTitik ?? t.kode_titik ?? '').trim(),
    deskripsi: String(t.deskripsi ?? '').trim() || null,
    isbb_c: jenis === 'ISBB' ? angkaAtauNull(t.isbb) ?? hitungIsbb({
      tdb: angkaAtauNull(t.tdb), tgb: angkaAtauNull(t.tgb), tg: angkaAtauNull(t.tgbb),
      luarRuangan: Boolean(t.luarRuangan),
    }) : null,
    isbb_komponen: jenis === 'ISBB' ? {
      tdb: angkaAtauNull(t.tdb), tgb: angkaAtauNull(t.tgb), tgbb: angkaAtauNull(t.tgbb),
      luarRuangan: Boolean(t.luarRuangan),
    } : {},
    beban_kerja: jenis === 'ISBB' ? String(t.bebanKerja ?? '').trim() || null : null,
    getaran_ms2: jenis === 'GETARAN' ? angkaAtauNull(t.getaran) : null,
    getaran_konteks: jenis === 'GETARAN' ? (String(t.konteks ?? 'tangan') === 'seluruh_tubuh' ? 'seluruh_tubuh' : 'tangan') : null,
    getaran_komponen: jenis === 'GETARAN' ? {
      x: angkaAtauNull(t.x), y: angkaAtauNull(t.y), z: angkaAtauNull(t.z),
      tersangkaDominan: String(t.tersangkaDominan ?? '') || null,
    } : {},
    durasi_paparan_menit: jenis === 'GETARAN' ? angkaAtauNull(t.durasiMenit) : null,
    parameter: jenis === 'KIMIA' ? String(t.parameter ?? '').trim().toUpperCase() : null,
    nilai: jenis === 'KIMIA' ? angkaAtauNull(t.nilai) : null,
    satuan: jenis === 'KIMIA' ? String(t.satuan ?? '').trim() || null : null,
    durasi_menit: jenis === 'KIMIA' ? angkaAtauNull(t.durasiMenit) : null,
  }));

  const { error: titikError } = await client.from('higiene_ukur_titik').insert(baris);
  if (titikError) {
    if (belumAda(titikError.message)) {
      return NextResponse.json({ error: 'Tabel higiene_ukur_titik belum tersedia di database.' }, { status: 500 });
    }
    return NextResponse.json({ error: `Gagal menyimpan titik ukur: ${titikError.message}` }, { status: 500 });
  }

  return NextResponse.json({ success: true, id: sesiId, jumlahTitik: baris.length });
}
