import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';
import {
  SUMBER_EVALUASI_LABEL,
  arahBawaan,
  nilaiEfektivitas,
  ringkasEfektivitas,
  type BarisEvaluasi,
  type SumberEvaluasi,
} from '@/lib/pengendalian-efektivitas';

export const dynamic = 'force-dynamic';

/**
 * /api/pengendalian/evaluasi — Efektivitas tindakan pengendalian.
 *
 * ISO 45001:2018 klausul 9.1.2 & 10.2: tindakan korektif harus diverifikasi
 * efektivitasnya (selisih sebelum–sesudah), bukan hanya ditutup statusnya.
 *
 * GET  ?site=<site>&sumber=<SUMBER>  → daftar + ringkasan efektivitas
 * POST { sumber, parameter, nilai_awal, nilai_akhir, ambang, ... }
 * PATCH { id, ... }                 → koreksi data evaluasi
 *
 * Akses baca: superuser, administrator, manager, pic (site sendiri).
 * Akses tulis: superuser, administrator, pic (site sendiri).
 */
const ROLES_BACA = ['superuser', 'administrator', 'manager', 'pic'];
const ROLES_TULIS = ['superuser', 'administrator', 'pic'];

const belumAda = (pesan: string) =>
  /42P01|PGRST205|does not exist|schema cache/i.test(pesan);

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_BACA.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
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
  const sumber = req.nextUrl.searchParams.get('sumber')?.trim() || '';

  let q = client
    .from('pengendalian_evaluasi')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(500);
  if (site) q = q.eq('site', site);
  if (sumber) q = q.eq('sumber', sumber);

  const { data, error } = await q;
  if (error) {
    if (belumAda(error.message)) {
      return NextResponse.json({
        success: true,
        data: [],
        ringkasan: ringkasEfektivitas([]),
        sumberLabel: SUMBER_EVALUASI_LABEL,
        tabelSiap: false,
        catatan: 'Tabel pengendalian_evaluasi belum tersedia di database.',
      });
    }
    return NextResponse.json({ error: 'Gagal membaca evaluasi pengendalian.' }, { status: 500 });
  }

  const rows = (data ?? []).map((r: Record<string, unknown>) => ({
    ...r,
    hasil: nilaiEfektivitas({
      sumber: String(r.sumber ?? ''),
      parameter: String(r.parameter ?? ''),
      nilai_awal: r.nilai_awal as number | null,
      nilai_akhir: r.nilai_akhir as number | null,
      ambang: r.ambang as number | null,
      arah_perbaikan: r.arah_perbaikan as string | null,
    }),
  }));

  return NextResponse.json({
    success: true,
    tabelSiap: true,
    data: rows,
    ringkasan: ringkasEfektivitas(rows as unknown as BarisEvaluasi[]),
    sumberLabel: SUMBER_EVALUASI_LABEL,
  });
}

/** Membaca angka dengan aman; '' / null → null (bukan 0). */
function angka(v: unknown): number | null {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(String(v).replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const sumber = String(body?.sumber ?? '').trim() as SumberEvaluasi;
  const parameter = String(body?.parameter ?? '').trim();
  if (!sumber || !SUMBER_EVALUASI_LABEL[sumber]) {
    return NextResponse.json({ error: 'Sumber pengendalian tidak dikenal.' }, { status: 400 });
  }
  if (!parameter) {
    return NextResponse.json({ error: 'Parameter wajib diisi.' }, { status: 400 });
  }

  const site = String(body?.site ?? '').trim() || null;
  if (caller.role === 'pic' && (!caller.site || String(site ?? '').toLowerCase() !== caller.site.toLowerCase())) {
    return NextResponse.json({ error: 'PIC hanya dapat mencatat evaluasi site sendiri.' }, { status: 403 });
  }

  const nilaiAwal = angka(body?.nilai_awal);
  const nilaiAkhir = angka(body?.nilai_akhir);
  const ambang = angka(body?.ambang);

  const hasil = nilaiEfektivitas({
    sumber,
    parameter,
    nilai_awal: nilaiAwal,
    nilai_akhir: nilaiAkhir,
    ambang,
    arah_perbaikan: body?.arah_perbaikan || arahBawaan(sumber),
  });

  const { data, error } = await adminClient()
    .from('pengendalian_evaluasi')
    .insert({
      sumber,
      jenis_referensi: String(body?.jenis_referensi ?? '').trim() || null,
      referensi_id: String(body?.referensi_id ?? '').trim() || null,
      pica_id: body?.pica_id || null,
      site,
      parameter,
      satuan: String(body?.satuan ?? '').trim() || null,
      nilai_awal: nilaiAwal,
      nilai_akhir: nilaiAkhir,
      ambang,
      arah_perbaikan: body?.arah_perbaikan || arahBawaan(sumber),
      tanggal_awal: String(body?.tanggal_awal ?? '').slice(0, 10) || null,
      tanggal_akhir: String(body?.tanggal_akhir ?? '').slice(0, 10) || null,
      status_efektif: hasil.status,
      keterangan: String(body?.keterangan ?? '').trim() || hasil.keterangan,
      evaluator: caller.fullName || caller.username || caller.userId,
    })
    .select()
    .single();

  if (error) {
    if (belumAda(error.message)) {
      return NextResponse.json({
        error: 'Tabel pengendalian_evaluasi belum tersedia di database.',
      }, { status: 500 });
    }
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  return NextResponse.json({ success: true, data, hasil });
}

export async function PATCH(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const id = String(body?.id ?? '').trim();
  if (!id) return NextResponse.json({ error: 'ID wajib diisi.' }, { status: 400 });

  const patch: Record<string, unknown> = {};
  if (body?.nilai_awal !== undefined) patch.nilai_awal = angka(body.nilai_awal);
  if (body?.nilai_akhir !== undefined) patch.nilai_akhir = angka(body.nilai_akhir);
  if (body?.ambang !== undefined) patch.ambang = angka(body.ambang);
  if (body?.parameter !== undefined) patch.parameter = String(body.parameter).trim();
  if (body?.satuan !== undefined) patch.satuan = String(body.satuan).trim() || null;
  if (body?.keterangan !== undefined) patch.keterangan = String(body.keterangan).trim() || null;

  const { data: ada } = await adminClient()
    .from('pengendalian_evaluasi')
    .select('sumber,nilai_awal,nilai_akhir,ambang,arah_perbaikan')
    .eq('id', id)
    .maybeSingle();

  if (!ada) return NextResponse.json({ error: 'Evaluasi tidak ditemukan.' }, { status: 404 });

  const hasil = nilaiEfektivitas({
    sumber: String(ada.sumber ?? ''),
    parameter: String(patch.parameter ?? ''),
    nilai_awal: (patch.nilai_awal !== undefined ? patch.nilai_awal : ada.nilai_awal) as number | null,
    nilai_akhir: (patch.nilai_akhir !== undefined ? patch.nilai_akhir : ada.nilai_akhir) as number | null,
    ambang: (patch.ambang !== undefined ? patch.ambang : ada.ambang) as number | null,
    arah_perbaikan: (patch.arah_perbaikan ?? ada.arah_perbaikan) as string | null,
  });
  patch.status_efektif = hasil.status;

  const { error } = await adminClient().from('pengendalian_evaluasi').update(patch).eq('id', id);
  if (error) return NextResponse.json({ error: error.message }, { status: 500 });
  return NextResponse.json({ success: true, hasil });
}
