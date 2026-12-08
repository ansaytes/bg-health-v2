import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';

export const dynamic = 'force-dynamic';

const ROLES_BACA = ['superuser', 'administrator', 'manager', 'pic'];
const ROLES_TULIS = ['superuser', 'administrator', 'pic'];

const belumAdaTabel = (pesan: string) =>
  /42P01|PGRST205|does not exist|schema cache|Could not find the table/i.test(pesan);

function statusMou(tgl: string): { status: 'aktif' | 'mendekati' | 'kedaluwarsa'; sisaHari: number } {
  const target = new Date(`${tgl}T00:00:00`).getTime();
  const now = new Date().setHours(0, 0, 0, 0);
  const sisaHari = Math.ceil((target - now) / 86_400_000);
  if (sisaHari < 0) return { status: 'kedaluwarsa', sisaHari };
  if (sisaHari <= 60) return { status: 'mendekati', sisaHari };
  return { status: 'aktif', sisaHari };
}

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_BACA.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const siteParam = req.nextUrl.searchParams.get('site')?.trim() || '';
  const tahun = req.nextUrl.searchParams.get('tahun')?.trim() || '';
  if (caller.role === 'pic' && !caller.site) {
    return NextResponse.json({ error: 'Site PIC belum ditetapkan.' }, { status: 403 });
  }
  const site = caller.role === 'pic' ? caller.site! : siteParam;
  const client = adminClient();

  // 1. Muat RS Rujukan MoU
  let qRs = client.from('medevac_rujukan_rs').select('*').eq('aktif', true).order('mou_berlaku_sd', { ascending: true });
  if (site) qRs = qRs.eq('site', site);
  const { data: rsData, error: rsErr } = await qRs;

  if (rsErr && belumAdaTabel(rsErr.message)) {
    return NextResponse.json({
      success: true,
      tabelSiap: false,
      catatan: 'Tabel medevac_rujukan_rs dan medevac_log belum tersedia di database.',
    });
  }

  // 2. Muat Log MEDEVAC
  let qLog = client.from('medevac_log').select('*').order('tanggal', { ascending: false }).limit(300);
  if (site) qLog = qLog.eq('site', site);
  if (tahun && /^\d{4}$/.test(tahun)) {
    qLog = qLog.gte('tanggal', `${tahun}-01-01`).lte('tanggal', `${tahun}-12-31`);
  }
  const { data: logData, error: logErr } = await qLog;
  if (logErr && belumAdaTabel(logErr.message)) {
    return NextResponse.json({
      success: true,
      tabelSiap: false,
      catatan: 'Tabel medevac_log belum tersedia di database.',
    });
  }

  // 3. Tarik otomatis rujukan RS dari Kunjungan Berobat (terintegrasi)
  let rujukanKlinik: { id: string; tanggal: string; site: string; namaRs: string; sudahLog: boolean }[] = [];
  const logKunjunganIds = new Set(
    ((logData ?? []) as Record<string, unknown>[])
      .map((l) => String(l.kunjungan_id ?? ''))
      .filter(Boolean),
  );
  try {
    let qKunj = client
      .from('kunjungan_berobat')
      .select('id, tanggal, jobsite, nama_rs, rujuk_rs, is_medevac')
      .eq('rujuk_rs', true)
      .eq('is_medevac', true)
      .order('tanggal', { ascending: false })
      .limit(100);
    if (site) qKunj = qKunj.eq('jobsite', site);
    if (tahun && /^\d{4}$/.test(tahun)) {
      qKunj = qKunj.gte('tanggal', `${tahun}-01-01`).lte('tanggal', `${tahun}-12-31`);
    }
    const { data: kunjRows, error: kunjErr } = await qKunj;
    if (!kunjErr) {
      rujukanKlinik = ((kunjRows ?? []) as Record<string, unknown>[]).map((k) => ({
        id: String(k.id),
        tanggal: String(k.tanggal ?? '').slice(0, 10),
        site: String(k.jobsite ?? '-'),
        namaRs: String(k.nama_rs ?? 'RS Rujukan'),
        sudahLog: logKunjunganIds.has(String(k.id)),
      }));
    }
  } catch {}

  const rsList = ((rsData ?? []) as Record<string, unknown>[]).map((r) => {
    const tgl = String(r.mou_berlaku_sd ?? '').slice(0, 10);
    return {
      id: String(r.id),
      site: String(r.site ?? ''),
      namaRs: String(r.nama_rs ?? ''),
      tingkatFaskes: String(r.tingkat_faskes ?? ''),
      jarakKm: r.jarak_km != null ? Number(r.jarak_km) : null,
      estimasiMenit: r.estimasi_menit != null ? Number(r.estimasi_menit) : null,
      kontakDarurat: r.kontak_darurat ? String(r.kontak_darurat) : null,
      mouBerlakuSd: tgl,
      ...statusMou(tgl),
    };
  });

  const logs = ((logData ?? []) as Record<string, unknown>[]).map((l) => {
    const target = Number(l.target_menit ?? 15);
    const aktual = Number(l.aktual_menit ?? 0);
    return {
      id: String(l.id),
      site: String(l.site ?? ''),
      tanggal: String(l.tanggal ?? '').slice(0, 10),
      jenis: String(l.jenis ?? 'DRILL') as 'DRILL' | 'NYATA',
      lokasiJemput: String(l.lokasi_jemput ?? ''),
      rsTujuan: String(l.rs_tujuan ?? ''),
      armadaAmbulans: l.armada_ambulans ? String(l.armada_ambulans) : null,
      targetMenit: target,
      aktualMenit: aktual,
      tepatTarget: aktual <= target,
      kunjunganId: l.kunjungan_id ? String(l.kunjungan_id) : null,
      kendala: l.kendala ? String(l.kendala) : null,
      tindakLanjut: l.tindak_lanjut ? String(l.tindak_lanjut) : null,
    };
  });

  const totalLog = logs.length;
  const drillCount = logs.filter((l) => l.jenis === 'DRILL').length;
  const nyataCount = logs.filter((l) => l.jenis === 'NYATA').length;
  const tepatCount = logs.filter((l) => l.tepatTarget).length;
  const rataAktual = totalLog ? Math.round(logs.reduce((a, l) => a + l.aktualMenit, 0) / totalLog) : null;

  const perSiteMap = new Map<string, { site: string; sum: number; count: number; targetSum: number }>();
  for (const l of logs) {
    const cur = perSiteMap.get(l.site) ?? { site: l.site, sum: 0, count: 0, targetSum: 0 };
    cur.sum += l.aktualMenit;
    cur.targetSum += l.targetMenit;
    cur.count += 1;
    perSiteMap.set(l.site, cur);
  }

  return NextResponse.json({
    success: true,
    tabelSiap: true,
    ringkasan: {
      totalLog,
      drillCount,
      nyataCount,
      tepatCount,
      terlambatCount: totalLog - tepatCount,
      persenTepat: totalLog ? Math.round((tepatCount / totalLog) * 100) : 0,
      rataAktual,
      rujukanKlinikTotal: rujukanKlinik.length,
      rujukanBelumLog: rujukanKlinik.filter((r) => !r.sudahLog).length,
      mouAktif: rsList.filter((r) => r.status === 'aktif').length,
      mouMendekati: rsList.filter((r) => r.status === 'mendekati').length,
      mouKedaluwarsa: rsList.filter((r) => r.status === 'kedaluwarsa').length,
    },
    perSiteResponse: [...perSiteMap.values()]
      .map((s) => ({
        site: s.site,
        rataMenit: Math.round(s.sum / s.count),
        targetMenit: Math.round(s.targetSum / s.count),
      }))
      .sort((a, b) => b.rataMenit - a.rataMenit),
    rsList,
    logs,
    rujukanKlinik,
  });
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const tipe = String(body?.tipe ?? 'log');
  const site = caller.role === 'pic' ? (caller.site || '') : String(body?.site ?? '').trim();

  if (!site) return NextResponse.json({ error: 'Site wajib diisi.' }, { status: 400 });

  const client = adminClient();

  if (tipe === 'rs') {
    const namaRs = String(body?.namaRs ?? '').trim();
    const mouBerlakuSd = String(body?.mouBerlakuSd ?? '').slice(0, 10);
    if (!namaRs || !/^\d{4}-\d{2}-\d{2}$/.test(mouBerlakuSd)) {
      return NextResponse.json({ error: 'Nama RS dan tanggal berlaku MoU wajib diisi.' }, { status: 400 });
    }
    const { error } = await client.from('medevac_rujukan_rs').insert({
      site,
      nama_rs: namaRs,
      tingkat_faskes: String(body?.tingkatFaskes ?? 'RS Tipe C / IGD 24 Jam').trim(),
      jarak_km: body?.jarakKm ? Number(body.jarakKm) : null,
      estimasi_menit: body?.estimasiMenit ? Number(body.estimasiMenit) : null,
      kontak_darurat: String(body?.kontakDarurat ?? '').trim() || null,
      mou_berlaku_sd: mouBerlakuSd,
      aktif: true,
    });
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  }

  // Simpan Log Drill / Evakuasi Nyata
  const tanggal = String(body?.tanggal ?? '').slice(0, 10);
  const jenis = String(body?.jenis ?? 'DRILL').toUpperCase() === 'NYATA' ? 'NYATA' : 'DRILL';
  const lokasiJemput = String(body?.lokasiJemput ?? '').trim();
  const rsTujuan = String(body?.rsTujuan ?? '').trim();
  const targetMenit = Number(body?.targetMenit ?? 15);
  const aktualMenit = Number(body?.aktualMenit ?? 0);

  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggal) || !lokasiJemput || !rsTujuan) {
    return NextResponse.json({ error: 'Tanggal, lokasi jemput, dan RS tujuan wajib diisi.' }, { status: 400 });
  }
  if (!Number.isFinite(aktualMenit) || aktualMenit <= 0) {
    return NextResponse.json({ error: 'Response time aktual harus lebih dari 0 menit.' }, { status: 400 });
  }

  const { error } = await client.from('medevac_log').insert({
    site,
    tanggal,
    jenis,
    lokasi_jemput: lokasiJemput,
    rs_tujuan: rsTujuan,
    armada_ambulans: String(body?.armadaAmbulans ?? '').trim() || null,
    target_menit: Number.isFinite(targetMenit) && targetMenit > 0 ? Math.round(targetMenit) : 15,
    aktual_menit: Math.round(aktualMenit),
    kunjungan_id: body?.kunjunganId ? String(body.kunjunganId) : null,
    kendala: String(body?.kendala ?? '').trim() || null,
    tindak_lanjut: String(body?.tindakLanjut ?? '').trim() || null,
  });

  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get('id')?.trim();
  const tipe = req.nextUrl.searchParams.get('tipe')?.trim() || 'log';
  if (!id) return NextResponse.json({ error: 'ID wajib diisi.' }, { status: 400 });

  const client = adminClient();
  const { error } = tipe === 'rs'
    ? await client.from('medevac_rujukan_rs').update({ aktif: false }).eq('id', id)
    : await client.from('medevac_log').delete().eq('id', id);

  if (error) return NextResponse.json({ error: 'Gagal menghapus data MEDEVAC.' }, { status: 500 });
  return NextResponse.json({ success: true });
}
