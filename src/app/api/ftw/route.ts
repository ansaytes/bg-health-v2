import { NextRequest, NextResponse } from 'next/server';

import {
  evaluasiFitToWork,
  RISIKO_KERJA_OPTIONS,
  SHIFT_FTW,
  type ShiftFtw,
} from '@/lib/fit-to-work';
import { decryptMCURecord } from '@/lib/encryption';
import {
  adminClient,
  denyUnlessOwnEmployee,
  denyUnlessQuestionnaireAccess,
  findEmployeeIdentity,
  findEmployeeIdentityForCaller,
  getCaller,
  pesanGalat,
  questionnaireIdentityColumns,
  readNumber,
} from '@/lib/questionnaire-store';

export const dynamic = 'force-dynamic';

const ROLES_DASHBOARD = ['superuser', 'administrator', 'manager', 'pic'];
const ROLES_PETUGAS = ['superuser', 'administrator', 'pic'];

const belumAdaTabel = (pesan: string) =>
  /42P01|PGRST205|does not exist|schema cache|Could not find the table/i.test(pesan);

function angkaAtauNull(v: unknown, min: number, max: number): number | null {
  if (v === '' || v === null || v === undefined) return null;
  const n = Number(String(v).replace(',', '.'));
  if (!Number.isFinite(n) || n < min || n > max) return null;
  return n;
}

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);

  if (req.nextUrl.searchParams.get('dashboard') === '1') {
    if (!caller || !ROLES_DASHBOARD.includes(String(caller.role))) {
      return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
    }

    const siteParam = req.nextUrl.searchParams.get('site')?.trim() || '';
    const tanggal = req.nextUrl.searchParams.get('tanggal')?.trim() || '';
    if (caller.role === 'pic' && !caller.site) {
      return NextResponse.json({ error: 'Site PIC belum ditetapkan.' }, { status: 403 });
    }
    const siteFilter = caller.role === 'pic' ? caller.site! : siteParam;

    const client = adminClient();
    let q = client
      .from('fit_to_work')
      .select('*')
      .order('tgl_ftw', { ascending: false })
      .order('created_at', { ascending: false })
      .limit(400);

    if (siteFilter) q = q.eq('site', siteFilter);
    if (tanggal && /^\d{4}-\d{2}-\d{2}$/.test(tanggal)) q = q.eq('tgl_ftw', tanggal);

    const { data, error } = await q;
    if (error) {
      if (belumAdaTabel(error.message)) {
        return NextResponse.json({
          success: true,
          tabelSiap: false,
          catatan: 'Tabel fit_to_work belum tersedia di database.',
        });
      }
      return NextResponse.json({ error: 'Gagal memuat dashboard Fit-to-Work.' }, { status: 500 });
    }

    const rows = (data ?? []) as Record<string, unknown>[];
    const total = rows.length;
    const fit = rows.filter((r) => r.status_ftw === 'FIT').length;
    const monitoring = rows.filter((r) => r.status_ftw === 'FIT_MONITORING').length;
    const unfit = rows.filter((r) => r.status_ftw === 'UNFIT').length;

    let sumTidur = 0;
    let sumKss = 0;
    let sumPvt = 0;
    let countPvt = 0;
    const perShiftMap = new Map<string, { shift: string; fit: number; monitoring: number; unfit: number }>();
    const perRisikoMap = new Map<string, { risiko: string; perhatian: number; total: number }>();
    const perDeptMap = new Map<string, { departemen: string; fit: number; total: number }>();
    const kssDist = { aman: 0, waspada: 0, tinggi: 0 };

    for (const r of rows) {
      sumTidur += Number(r.tidur_24j ?? 0);
      const kss = Number(r.kss_skor ?? 0);
      sumKss += kss;
      if (kss >= 8) kssDist.tinggi += 1;
      else if (kss >= 6) kssDist.waspada += 1;
      else kssDist.aman += 1;

      if (r.pvt_mean_ms != null && Number.isFinite(Number(r.pvt_mean_ms))) {
        sumPvt += Number(r.pvt_mean_ms);
        countPvt += 1;
      }

      const sh = String(r.shift || 'Pagi');
      const curSh = perShiftMap.get(sh) ?? { shift: sh, fit: 0, monitoring: 0, unfit: 0 };
      if (r.status_ftw === 'FIT') curSh.fit += 1;
      else if (r.status_ftw === 'FIT_MONITORING') curSh.monitoring += 1;
      else curSh.unfit += 1;
      perShiftMap.set(sh, curSh);

      const rk = String(r.pekerjaan_risiko || 'Umum');
      const curRk = perRisikoMap.get(rk) ?? { risiko: rk, perhatian: 0, total: 0 };
      curRk.total += 1;
      if (r.status_ftw !== 'FIT') curRk.perhatian += 1;
      perRisikoMap.set(rk, curRk);

      const dept = String(r.department || 'Lainnya');
      const curDept = perDeptMap.get(dept) ?? { departemen: dept, fit: 0, total: 0 };
      curDept.total += 1;
      if (r.status_ftw === 'FIT') curDept.fit += 1;
      perDeptMap.set(dept, curDept);
    }

    const perhatian = rows
      .filter((r) => r.status_ftw !== 'FIT')
      .slice(0, 15)
      .map((r) => {
        const dec = decryptMCURecord(r);
        return {
          id: String(r.id),
          nama: String(dec.nama ?? '-'),
          nik: String(dec.nik ?? '-'),
          site: String(r.site ?? '-'),
          department: String(r.department ?? '-'),
          tglFtw: String(r.tgl_ftw ?? '').slice(0, 10),
          shift: String(r.shift ?? 'Pagi'),
          risiko: String(r.pekerjaan_risiko ?? 'Umum'),
          tidur24j: Number(r.tidur_24j ?? 0),
          kssSkor: Number(r.kss_skor ?? 0),
          pvtMeanMs: r.pvt_mean_ms != null ? Number(r.pvt_mean_ms) : null,
          status: String(r.status_ftw),
          alasan: Array.isArray(r.alasan_status) ? r.alasan_status.map(String) : [],
        };
      });

    return NextResponse.json({
      success: true,
      tabelSiap: true,
      ringkasan: {
        total,
        fit,
        monitoring,
        unfit,
        persenFit: total ? Math.round((fit / total) * 100) : 0,
        rataTidur: total ? Number((sumTidur / total).toFixed(1)) : null,
        rataKss: total ? Number((sumKss / total).toFixed(1)) : null,
        rataPvtMs: countPvt ? Math.round(sumPvt / countPvt) : null,
      },
      perShift: [...perShiftMap.values()],
      perRisiko: [...perRisikoMap.values()].sort((a, b) => b.perhatian - a.perhatian),
      perDepartemen: [...perDeptMap.values()]
        .map((d) => ({ departemen: d.departemen, persenFit: d.total ? Math.round((d.fit / d.total) * 100) : 0, total: d.total }))
        .sort((a, b) => a.persenFit - b.persenFit)
        .slice(0, 8),
      sebaranKss: [
        { label: 'Segar / Biasa (1–5)', jumlah: kssDist.aman },
        { label: 'Agak Mengantuk (6–7)', jumlah: kssDist.waspada },
        { label: 'Mengantuk Berat (8–9)', jumlah: kssDist.tinggi },
      ],
      perhatian,
    });
  }

  // Mode Data Entry / Pekerja
  const denied = denyUnlessQuestionnaireAccess(caller);
  if (denied) return denied;

  const query = req.nextUrl.searchParams.get('query')?.trim() ?? '';
  const isPetugas = Boolean(caller && ROLES_PETUGAS.includes(String(caller.role)));

  const identity = query && query !== 'self' && isPetugas
    ? await findEmployeeIdentity(query)
    : await findEmployeeIdentityForCaller(caller!);

  if (!identity) {
    return NextResponse.json(
      { error: 'Data profil karyawan tidak ditemukan. Hubungi administrator/HR.' },
      { status: 404 },
    );
  }

  if (isPetugas && caller?.role === 'pic' && caller.site && identity.site && identity.site.toLowerCase() !== caller.site.toLowerCase()) {
    return NextResponse.json({ error: 'PIC hanya dapat melihat karyawan site sendiri.' }, { status: 403 });
  }

  if (!isPetugas) {
    const ownDenied = denyUnlessOwnEmployee(caller!, identity);
    if (ownDenied) return ownDenied;
  }

  const client = adminClient();
  const { data: rows, error } = await client
    .from('fit_to_work')
    .select('tgl_ftw, shift, pekerjaan_risiko, tidur_24j, kss_skor, pvt_mean_ms, status_ftw, alasan_status, rekomendasi, diisi_oleh')
    .eq('nik_karyawan_hash', identity.nikKaryawanHash)
    .order('tgl_ftw', { ascending: false })
    .limit(20);

  // Cek apakah pekerja memiliki catatan Return-to-Work (FIT_WITH_NOTE) atau episode sakit AKTIF
  let rtwNotice: {
    status: string;
    jenisSakit: string | null;
    tanggalMulai: string;
    tanggalKembaliKerja: string | null;
    catatanBatasan: string | null;
  } | null = null;
  try {
    const { data: epRows } = await client
      .from('sakit_episode')
      .select('id, status, jenis_sakit, tanggal_mulai_sakit, tanggal_kembali_kerja')
      .eq('nik_hash', identity.nikKaryawanHash)
      .in('status', ['AKTIF', 'FIT_WITH_NOTE'])
      .order('tanggal_mulai_sakit', { ascending: false })
      .limit(1);
    const ep = epRows?.[0] as Record<string, unknown> | undefined;
    if (ep) {
      const { data: rekRows } = await client
        .from('sakit_rekomendasi')
        .select('catatan_batasan')
        .eq('episode_id', String(ep.id))
        .order('tanggal_penilaian', { ascending: false })
        .limit(1);
      rtwNotice = {
        status: String(ep.status ?? ''),
        jenisSakit: ep.jenis_sakit ? String(ep.jenis_sakit) : null,
        tanggalMulai: String(ep.tanggal_mulai_sakit ?? '').slice(0, 10),
        tanggalKembaliKerja: ep.tanggal_kembali_kerja ? String(ep.tanggal_kembali_kerja).slice(0, 10) : null,
        catatanBatasan: rekRows?.[0]?.catatan_batasan ? String(rekRows[0].catatan_batasan) : null,
      };
    }
  } catch {
    // Abaikan bila skema sakit_episode belum tersedia
  }

  return NextResponse.json({
    identity,
    historyAvailable: !error,
    serverTime: new Date().toISOString(),
    rtwNotice,
    history: (rows ?? []).map((r) => ({
      tanggal: String(r.tgl_ftw ?? ''),
      shift: String(r.shift ?? ''),
      risiko: String(r.pekerjaan_risiko ?? ''),
      tidur24j: Number(r.tidur_24j ?? 0),
      kssSkor: Number(r.kss_skor ?? 0),
      pvtMeanMs: r.pvt_mean_ms != null ? Number(r.pvt_mean_ms) : null,
      status: String(r.status_ftw ?? ''),
      alasan: Array.isArray(r.alasan_status) ? r.alasan_status.map(String) : [],
      rekomendasi: String(r.rekomendasi ?? ''),
      diisiOleh: String(r.diisi_oleh ?? ''),
    })),
  });
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  const denied = denyUnlessQuestionnaireAccess(caller);
  if (denied) return denied;

  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Body permintaan tidak valid.' }, { status: 400 });
  }

  const isPetugas = Boolean(caller && ROLES_PETUGAS.includes(String(caller.role)));
  const nikTarget = String(body.nikTarget ?? '').trim();

  const identity = nikTarget && isPetugas
    ? await findEmployeeIdentity(nikTarget)
    : await findEmployeeIdentityForCaller(caller!);

  if (!identity) {
    return NextResponse.json({ error: 'Data profil karyawan tidak ditemukan.' }, { status: 404 });
  }
  if (!isPetugas) {
    const ownDenied = denyUnlessOwnEmployee(caller!, identity);
    if (ownDenied) return ownDenied;
  }

  const tglFtw = String(body.tglFtw ?? '').trim() || new Date().toISOString().slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tglFtw)) {
    return NextResponse.json({ error: 'Format tanggal tidak valid (YYYY-MM-DD).' }, { status: 400 });
  }

  const shiftRaw = String(body.shift ?? 'Pagi').trim() as ShiftFtw;
  const shift: ShiftFtw = SHIFT_FTW.includes(shiftRaw) ? shiftRaw : 'Pagi';

  const risikoRaw = String(body.pekerjaanRisiko ?? 'Umum').trim();
  const pekerjaanRisiko = (RISIKO_KERJA_OPTIONS as readonly string[]).includes(risikoRaw) ? risikoRaw : 'Umum';

  const tidur24j = angkaAtauNull(body.tidur24j, 0, 24);
  if (tidur24j === null) {
    return NextResponse.json({ error: 'Durasi tidur 24 jam wajib diisi (0–24 jam).' }, { status: 400 });
  }

  const kssSkor = readNumber(body.kssSkor, 1, 9);
  if (kssSkor === null) {
    return NextResponse.json({ error: 'Skor kantuk KSS wajib dipilih (1–9).' }, { status: 400 });
  }

  const pvtMeanMs = angkaAtauNull(body.pvtMeanMs, 80, 5000);
  const pvtLapses = angkaAtauNull(body.pvtLapses, 0, 50);
  const pvtFalseStarts = angkaAtauNull(body.pvtFalseStarts, 0, 50);
  const pvtTrials = angkaAtauNull(body.pvtTrials, 1, 50);

  const tdSistol = angkaAtauNull(body.tdSistol, 60, 260);
  const tdDiastol = angkaAtauNull(body.tdDiastol, 30, 160);
  const nadi = angkaAtauNull(body.nadi, 30, 220);
  const suhuC = angkaAtauNull(body.suhuC, 34, 43);

  const hasil = evaluasiFitToWork({
    tidur24j,
    kssSkor,
    pekerjaanRisiko,
    obatKantuk: Boolean(body.obatKantuk),
    alkohol: Boolean(body.alkohol),
    keluhanFisik: Boolean(body.keluhanFisik),
    pvtMeanMs: pvtMeanMs != null ? Math.round(pvtMeanMs) : null,
    pvtLapses: pvtLapses != null ? Math.round(pvtLapses) : null,
    tdSistol: tdSistol != null ? Math.round(tdSistol) : null,
    tdDiastol: tdDiastol != null ? Math.round(tdDiastol) : null,
    nadi: nadi != null ? Math.round(nadi) : null,
    suhuC,
  });

  const payload = {
    ...questionnaireIdentityColumns(identity),
    tgl_ftw: tglFtw,
    shift,
    pekerjaan_risiko: pekerjaanRisiko,
    tidur_24j: tidur24j,
    kss_skor: kssSkor,
    obat_kantuk: Boolean(body.obatKantuk),
    alkohol: Boolean(body.alkohol),
    keluhan_fisik: Boolean(body.keluhanFisik),
    keluhan_detail: String(body.keluhanDetail ?? '').trim() || null,
    pvt_mean_ms: pvtMeanMs != null ? Math.round(pvtMeanMs) : null,
    pvt_lapses: pvtLapses != null ? Math.round(pvtLapses) : null,
    pvt_false_starts: pvtFalseStarts != null ? Math.round(pvtFalseStarts) : null,
    pvt_trials: pvtTrials != null ? Math.round(pvtTrials) : null,
    td_sistol: tdSistol != null ? Math.round(tdSistol) : null,
    td_diastol: tdDiastol != null ? Math.round(tdDiastol) : null,
    nadi: nadi != null ? Math.round(nadi) : null,
    suhu_c: suhuC,
    status_ftw: hasil.status,
    alasan_status: hasil.alasan,
    rekomendasi: hasil.rekomendasi,
    diisi_oleh: isPetugas ? `Petugas (${caller?.fullName || caller?.username || caller?.role})` : 'Pekerja Mandiri',
    catatan: String(body.catatan ?? '').trim() || null,
  };

  try {
    const client = adminClient();
    const { error } = await client
      .from('fit_to_work')
      .upsert(payload, { onConflict: 'nik_karyawan_hash,tgl_ftw,shift' });

    if (error) {
      if (belumAdaTabel(error.message)) {
        return NextResponse.json(
          { error: 'Tabel fit_to_work belum dibuat di database. Jalankan migrasi SQL terlebih dahulu.' },
          { status: 500 },
        );
      }
      throw error;
    }

    return NextResponse.json({
      success: true,
      hasil,
    });
  } catch (error) {
    return NextResponse.json(
      { error: pesanGalat(error, 'Penyimpanan Fit-to-Work') },
      { status: 500 },
    );
  }
}
