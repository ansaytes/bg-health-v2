import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';

export const dynamic = 'force-dynamic';

const ROLES_BACA = ['superuser', 'administrator', 'manager', 'pic'];

function rentangTriwulan(tahun: number, triwulan: string): { start: string; end: string; label: string; bulanList: number[] } {
  if (triwulan === '1') return { start: `${tahun}-01-01`, end: `${tahun}-03-31`, label: `Triwulan I (${tahun})`, bulanList: [1, 2, 3] };
  if (triwulan === '2') return { start: `${tahun}-04-01`, end: `${tahun}-06-30`, label: `Triwulan II (${tahun})`, bulanList: [4, 5, 6] };
  if (triwulan === '3') return { start: `${tahun}-07-01`, end: `${tahun}-09-30`, label: `Triwulan III (${tahun})`, bulanList: [7, 8, 9] };
  if (triwulan === '4') return { start: `${tahun}-10-01`, end: `${tahun}-12-31`, label: `Triwulan IV (${tahun})`, bulanList: [10, 11, 12] };
  return { start: `${tahun}-01-01`, end: `${tahun}-12-31`, label: `Tahunan (${tahun})`, bulanList: [1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12] };
}

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_BACA.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const siteParam = req.nextUrl.searchParams.get('site')?.trim() || '';
  const tahun = Number(req.nextUrl.searchParams.get('tahun') || new Date().getFullYear());
  const triwulan = req.nextUrl.searchParams.get('triwulan')?.trim() || 'all';

  if (caller.role === 'pic' && !caller.site) {
    return NextResponse.json({ error: 'Site PIC belum ditetapkan.' }, { status: 403 });
  }
  const site = caller.role === 'pic' ? caller.site! : (siteParam === 'All Site' ? '' : siteParam);
  const periode = rentangTriwulan(Number.isFinite(tahun) ? tahun : new Date().getFullYear(), triwulan);
  const client = adminClient();

  // 1. Statistik Kesehatan Kerja (health_indicators)
  let qHi = client
    .from('health_indicators')
    .select('tahun, bulan, jobsite, man_power, man_hours, kunjungan_klinik, tk_sakit, absensi_sakit, spell, rkk, cmr, mfr, ssr, asr, fr_pak, kaptk')
    .eq('tahun', tahun)
    .in('bulan', periode.bulanList);
  if (site) qHi = qHi.eq('jobsite', site);
  const { data: hiRows } = await qHi;

  const hi = (hiRows ?? []) as Record<string, unknown>[];
  const sumNum = (k: string) => hi.reduce((a, r) => a + Number(r[k] ?? 0), 0);
  const avgNum = (k: string) => (hi.length ? Number((sumNum(k) / hi.length).toFixed(2)) : 0);

  // 2. Fit-to-Work (jika tabel sudah ada)
  let ftwRingkasan = { total: 0, fit: 0, note: 0, unfit: 0, persenFit: 0 };
  try {
    let qFtw = client
      .from('fit_to_work')
      .select('status_ftw')
      .gte('tgl_ftw', periode.start)
      .lte('tgl_ftw', periode.end);
    if (site) qFtw = qFtw.eq('site', site);
    const { data: ftwRows } = await qFtw;
    const ftw = (ftwRows ?? []) as Record<string, unknown>[];
    const total = ftw.length;
    const fit = ftw.filter((r) => r.status_ftw === 'FIT').length;
    const note = ftw.filter((r) => r.status_ftw === 'FIT_MONITORING').length;
    const unfit = ftw.filter((r) => r.status_ftw === 'UNFIT').length;
    ftwRingkasan = { total, fit, note, unfit, persenFit: total ? Math.round((fit / total) * 100) : 0 };
  } catch {}

  // 3. Higiene Industri (higiene_ukur)
  let higieneSesi = 0;
  try {
    let qHig = client
      .from('higiene_ukur')
      .select('id')
      .gte('tanggal', periode.start)
      .lte('tanggal', periode.end);
    if (site) qHig = qHig.eq('site', site);
    const { data: higRows } = await qHig;
    higieneSesi = (higRows ?? []).length;
  } catch {}

  // 4. Register PAK
  let pakTotal = 0;
  try {
    let qPak = client
      .from('pak_register')
      .select('id')
      .gte('tanggal_diterima', periode.start)
      .lte('tanggal_diterima', periode.end);
    if (site) qPak = qPak.eq('jobsite_nama', site);
    const { data: pakRows } = await qPak;
    pakTotal = (pakRows ?? []).length;
  } catch {}

  // 5. Legalitas Personel
  let legalitas = { total: 0, aktif: 0, kedaluwarsa: 0 };
  try {
    let qLeg = client.from('personel_legalitas').select('tanggal_berlaku').eq('aktif', true);
    if (site) qLeg = qLeg.eq('site', site);
    const { data: legRows } = await qLeg;
    const now = new Date().setHours(0, 0, 0, 0);
    const list = (legRows ?? []) as Record<string, unknown>[];
    const kedaluwarsa = list.filter((r) => new Date(`${String(r.tanggal_berlaku)}T00:00:00`).getTime() < now).length;
    legalitas = { total: list.length, aktif: list.length - kedaluwarsa, kedaluwarsa };
  } catch {}

  return NextResponse.json({
    success: true,
    site: site || 'Seluruh Jobsite',
    periode: periode.label,
    dihasilkanPada: new Date().toISOString(),
    statistik: {
      rataManPower: Math.round(avgNum('man_power')),
      totalManHours: sumNum('man_hours'),
      kunjunganKlinik: sumNum('kunjungan_klinik'),
      absensiSakit: sumNum('absensi_sakit'),
      rkk: avgNum('rkk'),
      cmr: avgNum('cmr'),
      mfr: avgNum('mfr'),
      ssr: avgNum('ssr'),
      asr: avgNum('asr'),
      frPak: avgNum('fr_pak'),
      kaptk: sumNum('kaptk'),
    },
    fitToWork: ftwRingkasan,
    higieneSesi,
    pakTotal,
    legalitas,
  });
}
