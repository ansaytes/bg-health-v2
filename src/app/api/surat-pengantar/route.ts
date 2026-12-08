import { NextRequest, NextResponse } from 'next/server';

import { decrypt, decryptEmployee, encrypt, hashField } from '@/lib/encryption';
import { integrationAdminClient } from '@/lib/integration-settings';
import { checkUserLegalitas } from '@/lib/legalitas-guard';
import { paketMcuDariHra, type HazardRingkas } from '@/lib/mcu-paket-hra';
import { getServerCaller, requireServerRole } from '@/lib/server-auth';
import { siteBatch } from '@/lib/site-filter';
import {
  formatNomorSuratPengantar,
  isWaitingStatus,
  type MasterFaskesMcu,
  type MasterKategoriMcu,
  type MasterMatrixMcu,
  type MasterParameterMcu,
  type ModePemeriksaan,
  type SuratPengantarBatchItem,
  type SuratPengantarConfig,
  type SuratPengantarItem,
  type VendorPaketMcu,
  hitungKebutuhanDanSelisihPaket,
} from '@/lib/surat-pengantar';
import { signSuratId } from '@/lib/surat-pengantar-sig';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabase = () => integrationAdminClient();

const ROLES_READ = ['superuser', 'administrator', 'hc', 'pic', 'manager'] as const;
const ROLES_CREATE = ['superuser', 'administrator', 'hc', 'pic'] as const;
const ROLES_MEDIC = ['superuser', 'administrator'] as const;

function isMissingTableError(err: { code?: string; message?: string } | null): boolean {
  if (!err) return false;
  return err.code === '42P01' || /surat_pengantar_mcu.*does not exist/i.test(err.message || '');
}

async function getCallerDisplayName(userId: string, fallbackRole: string): Promise<string> {
  const { data } = await supabase()
    .from('user_profiles')
    .select('full_name, username')
    .eq('user_id', userId)
    .maybeSingle();
  return String(data?.full_name || data?.username || fallbackRole);
}

async function getSuratConfig(): Promise<Partial<SuratPengantarConfig>> {
  const { data } = await supabase()
    .from('app_settings')
    .select('value')
    .eq('key', 'surat_pengantar_config')
    .maybeSingle();
  return ((data?.value ?? {}) as Partial<SuratPengantarConfig>) || {};
}

async function getNextNomorUrut(tahunSurat: number): Promise<number> {
  const db = supabase();
  const [resSingle, resBatch] = await Promise.all([
    db
      .from('surat_pengantar_mcu')
      .select('nomor_urut')
      .eq('tahun_surat', tahunSurat)
      .not('nomor_urut', 'is', null)
      .order('nomor_urut', { ascending: false })
      .limit(1)
      .maybeSingle(),
    db
      .from('surat_pengantar_batch')
      .select('nomor_urut')
      .eq('tahun_surat', tahunSurat)
      .not('nomor_urut', 'is', null)
      .order('nomor_urut', { ascending: false })
      .limit(1)
      .maybeSingle(),
  ]);
  const maxSingle = Number(resSingle.data?.nomor_urut) || 0;
  const maxBatch = Number(resBatch.data?.nomor_urut) || 0;
  return Math.max(maxSingle, maxBatch) + 1;
}

async function writeAudit(params: {
  surat_id?: string | null;
  batch_id?: string | null;
  action: 'CREATE' | 'UPDATE' | 'DELETE' | 'APPROVE' | 'REJECT' | 'BATCH_APPROVE' | 'OVERRIDE_DUPLIKAT';
  actor_user_id: string;
  actor_name: string;
  actor_role: string;
  before_data?: unknown;
  after_data?: unknown;
}) {
  try {
    await supabase().from('surat_pengantar_audit').insert({
      surat_id: params.surat_id ?? null,
      batch_id: params.batch_id ?? null,
      action: params.action,
      actor_user_id: params.actor_user_id,
      actor_name: params.actor_name,
      actor_role: params.actor_role,
      before_data: params.before_data ?? null,
      after_data: params.after_data ?? null,
    });
  } catch (e) {
    console.warn('surat_pengantar_audit write failed:', e);
  }
}

function mapRow(
  row: Record<string, any>,
  phoneMap?: Map<string, string>,
): SuratPengantarItem {
  const createdBy = row.created_by ? String(row.created_by) : null;
  return {
    id: String(row.id),
    no_surat: row.no_surat ? String(row.no_surat) : null,
    nomor_urut: typeof row.nomor_urut === 'number' ? row.nomor_urut : null,
    tahun_surat: Number(row.tahun_surat || new Date().getFullYear()),
    jenis_pengantar: String(row.jenis_pengantar || ''),
    is_calon_karyawan: Boolean(row.is_calon_karyawan),
    nik_karyawan: (row.nik_karyawan_enc ? decrypt(row.nik_karyawan_enc) : '') || '',
    nik_ktp: (row.nik_ktp_enc ? decrypt(row.nik_ktp_enc) : '') || '',
    nama: (row.nama_enc ? decrypt(row.nama_enc) : '') || '',
    jenis_kelamin: String(row.jenis_kelamin || ''),
    usia: typeof row.usia === 'number' ? row.usia : null,
    jabatan: String(row.jabatan || ''),
    departemen: String(row.departemen || ''),
    site: String(row.site || ''),
    client: String(row.client || ''),
    area: String(row.area || ''),
    mcu_record_id: row.mcu_record_id ? String(row.mcu_record_id) : null,
    tgl_mcu: row.tgl_mcu ? String(row.tgl_mcu).slice(0, 10) : null,
    faskes_id: row.faskes_id ? String(row.faskes_id) : null,
    faskes_tujuan: String(row.faskes_tujuan || ''),
    alamat_faskes: String(row.alamat_faskes || ''),
    metode_pembayaran: String(row.metode_pembayaran || 'Perusahaan'),
    tanggal_rencana: String(row.tanggal_rencana || '').slice(0, 10),
    is_mutasi: Boolean(row.is_mutasi),
    site_asal: String(row.site_asal || ''),
    site_tujuan: String(row.site_tujuan || ''),
    mode_pemeriksaan: (row.mode_pemeriksaan === 'MANUAL' ? 'MANUAL' : 'PAKET') as ModePemeriksaan,
    paket_vendor_id: row.paket_vendor_id ? String(row.paket_vendor_id) : null,
    paket_nama: String(row.paket_nama || ''),
    paket_pemeriksaan: Array.isArray(row.paket_pemeriksaan) ? row.paket_pemeriksaan : [],
    paket_sumber: row.paket_sumber || null,
    hra_risiko_tertinggi:
      typeof row.hra_risiko_tertinggi === 'number' ? row.hra_risiko_tertinggi : null,
    hra_hazard: Array.isArray(row.hra_hazard) ? row.hra_hazard : [],
    parameter_tambahan: String(row.parameter_tambahan || ''),
    parameter_abnormal: String(row.parameter_abnormal || ''),
    dokter_rujukan: Array.isArray(row.dokter_rujukan) ? row.dokter_rujukan : [],
    checklist_parameter_ids: Array.isArray(row.checklist_parameter_ids)
      ? row.checklist_parameter_ids
      : [],
    paragraf_pendukung: String(row.paragraf_pendukung || ''),
    catatan_pic: String(row.catatan_pic || ''),
    status: row.status,
    batch_id: row.batch_id ? String(row.batch_id) : null,
    override_duplikat: Boolean(row.override_duplikat),
    alasan_override: row.alasan_override ? String(row.alasan_override) : null,
    created_by: createdBy,
    created_by_name: String(row.created_by_name || ''),
    created_by_role: String(row.created_by_role || ''),
    pemohon_phone: createdBy && phoneMap ? phoneMap.get(createdBy) ?? null : null,
    hc_status: row.hc_status || null,
    hc_by_name: row.hc_by_name ? String(row.hc_by_name) : null,
    hc_at: row.hc_at ? String(row.hc_at) : null,
    hc_catatan: row.hc_catatan ? String(row.hc_catatan) : null,
    qshe_status: row.qshe_status || null,
    qshe_by_name: row.qshe_by_name ? String(row.qshe_by_name) : null,
    qshe_at: row.qshe_at ? String(row.qshe_at) : null,
    qshe_catatan: row.qshe_catatan ? String(row.qshe_catatan) : null,
    verify_sig:
      row.status === 'DISETUJUI'
        ? signSuratId(String(row.batch_id || row.id))
        : null,
    created_at: String(row.created_at || ''),
    updated_at: String(row.updated_at || ''),
  };
}

export async function GET(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_READ);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const statusFilter = searchParams.get('status') || '';
    const jenisFilter = searchParams.get('jenis') || '';
    const siteFilter = searchParams.get('site') || '';

    const db = supabase();
    let q = db
      .from('surat_pengantar_mcu')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(300);

    if (caller!.role === 'pic' && caller!.site) {
      q = q.or(`site.eq.${caller!.site},created_by.eq.${caller!.userId}`);
    } else if (siteFilter && siteFilter !== 'ALL') {
      q = q.eq('site', siteFilter);
    }

    if (statusFilter && statusFilter !== 'ALL') {
      q = q.eq('status', statusFilter);
    }
    if (jenisFilter && jenisFilter !== 'ALL') {
      q = q.eq('jenis_pengantar', jenisFilter);
    }

    const [{ data, error }, { data: batchRows }] = await Promise.all([
      q,
      db
        .from('surat_pengantar_batch')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100),
    ]);

    if (error) {
      if (isMissingTableError(error)) {
        return NextResponse.json({ data: [], batches: [], tabelSiap: false });
      }
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    const creatorIds = Array.from(
      new Set((data ?? []).map((r) => r.created_by).filter(Boolean).map(String)),
    );
    const phoneMap = new Map<string, string>();
    if (creatorIds.length > 0) {
      const { data: profs } = await db
        .from('user_profiles')
        .select('user_id, employee_nik_hash')
        .in('user_id', creatorIds);
      const nikHashes = (profs ?? [])
        .map((p) => p.employee_nik_hash)
        .filter(Boolean)
        .map(String);
      if (nikHashes.length > 0) {
        const { data: emps } = await db
          .from('employees')
          .select('nik_hash, phone_number')
          .in('nik_hash', nikHashes);
        const nikPhone = new Map<string, string>();
        for (const rawEmp of emps ?? []) {
          const e = decryptEmployee(rawEmp);
          if (e.nik_hash && e.phone_number) {
            nikPhone.set(String(e.nik_hash), String(e.phone_number));
          }
        }
        for (const p of profs ?? []) {
          const ph = p.employee_nik_hash ? nikPhone.get(String(p.employee_nik_hash)) : undefined;
          if (p.user_id && ph) phoneMap.set(String(p.user_id), ph);
        }
      }
    }

    const rows = (data ?? []).map((r) => mapRow(r as Record<string, any>, phoneMap));
    const batches: SuratPengantarBatchItem[] = (batchRows ?? []).map((b) => ({
      id: String(b.id),
      no_surat: b.no_surat ? String(b.no_surat) : null,
      nomor_urut: typeof b.nomor_urut === 'number' ? b.nomor_urut : null,
      tahun_surat: Number(b.tahun_surat || new Date().getFullYear()),
      site: String(b.site || ''),
      faskes_id: b.faskes_id ? String(b.faskes_id) : null,
      faskes_tujuan: String(b.faskes_tujuan || ''),
      alamat_faskes: b.alamat_faskes ? String(b.alamat_faskes) : null,
      tanggal_rencana: String(b.tanggal_rencana || '').slice(0, 10),
      mode_pemeriksaan: (b.mode_pemeriksaan === 'MANUAL' ? 'MANUAL' : 'PAKET') as ModePemeriksaan,
      paket_pemeriksaan: Array.isArray(b.paket_pemeriksaan) ? b.paket_pemeriksaan : [],
      paragraf_pendukung: b.paragraf_pendukung ? String(b.paragraf_pendukung) : null,
      status: b.status,
      created_by_name: b.created_by_name ? String(b.created_by_name) : null,
      qshe_by_name: b.qshe_by_name ? String(b.qshe_by_name) : null,
      qshe_at: b.qshe_at ? String(b.qshe_at) : null,
      qshe_catatan: b.qshe_catatan ? String(b.qshe_catatan) : null,
      verify_sig: b.status === 'DISETUJUI' ? signSuratId(String(b.id)) : null,
      created_at: String(b.created_at || ''),
    }));

    return NextResponse.json({ data: rows, batches, tabelSiap: true });
  } catch (err) {
    console.error('GET /api/surat-pengantar error:', err);
    return NextResponse.json({ error: 'Gagal memuat daftar surat pengantar' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_CREATE);
    if (denied) return denied;

    const db = supabase();
    const body = await req.json();
    const jenisKode = String(body.jenis_pengantar || '').trim();

    const { data: katRow } = await db
      .from('master_kategori_mcu')
      .select('*')
      .eq('kode', jenisKode)
      .eq('aktif', true)
      .maybeSingle();

    if (!katRow) {
      return NextResponse.json(
        { error: 'Kategori MCU tidak ditemukan atau tidak aktif di master referensi' },
        { status: 400 },
      );
    }

    const kategori = katRow as unknown as MasterKategoriMcu;
    const nama = String(body.nama || '').trim();
    const nikKaryawan = String(body.nik_karyawan || '').trim();
    const nikKtp = String(body.nik_ktp || '').trim();
    const isCalon = Boolean(body.is_calon_karyawan) || !nikKaryawan;
    const rawSite = String(body.site || '').trim();
    const site =
      caller!.role === 'pic' && caller!.site && !siteBatch(rawSite)
        ? caller!.site
        : rawSite || caller!.site || 'HEAD OFFICE';
    const clientName = String(body.client || '').trim();
    const areaName = String(body.area || '').trim();
    const faskesId = body.faskes_id ? String(body.faskes_id).trim() : null;
    const faskes = String(body.faskes_tujuan || '').trim();
    const alamatFaskes = String(body.alamat_faskes || '').trim();
    const metodePembayaran = String(body.metode_pembayaran || 'Perusahaan').trim();
    const tanggalRencana = String(body.tanggal_rencana || '').trim();

    if (!nama) {
      return NextResponse.json({ error: 'Nama karyawan / calon karyawan wajib diisi' }, { status: 400 });
    }
    if (!nikKaryawan && !nikKtp) {
      return NextResponse.json({ error: 'Minimal NIK Karyawan atau NIK KTP wajib diisi' }, { status: 400 });
    }
    if (!faskes) {
      return NextResponse.json({ error: 'Vendor / Faskes tujuan wajib diisi' }, { status: 400 });
    }
    if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalRencana)) {
      return NextResponse.json({ error: 'Tanggal rencana pemeriksaan wajib diisi' }, { status: 400 });
    }

    const nikKaryawanHash = nikKaryawan ? hashField(nikKaryawan) : null;
    const nikKtpHash = nikKtp ? hashField(nikKtp) : null;

    // Soft-Block Anti-Duplikat berdasarkan batas_duplikat_hari dari master_kategori_mcu
    let overrideDuplikat = false;
    let alasanOverride: string | null = null;
    if (kategori.batas_duplikat_hari > 0) {
      const cutoffIso = new Date(
        Date.now() - kategori.batas_duplikat_hari * 86400000,
      ).toISOString();
      const orParts: string[] = [];
      if (nikKaryawanHash) orParts.push(`nik_karyawan_hash.eq.${nikKaryawanHash}`);
      if (nikKtpHash) orParts.push(`nik_ktp_hash.eq.${nikKtpHash}`);

      if (orParts.length > 0) {
        const { data: dupRows } = await db
          .from('surat_pengantar_mcu')
          .select('id, no_surat, created_at, tanggal_rencana, status, faskes_tujuan')
          .eq('jenis_pengantar', jenisKode)
          .neq('status', 'DITOLAK')
          .gte('created_at', cutoffIso)
          .or(orParts.join(','))
          .order('created_at', { ascending: false })
          .limit(1);

        const dup = dupRows?.[0];
        if (dup) {
          const isMedicOrSuper = ROLES_MEDIC.includes(caller!.role as (typeof ROLES_MEDIC)[number]);
          const wantsOverride = Boolean(body.override_duplikat);
          const reason = String(body.alasan_override || '').trim();

          if (isMedicOrSuper && wantsOverride && reason) {
            overrideDuplikat = true;
            alasanOverride = reason;
          } else {
            return NextResponse.json(
              {
                error: `Pengajuan ${kategori.nama_label} sudah pernah dibuat dalam ${kategori.batas_duplikat_hari} hari terakhir (tanggal: ${String(dup.created_at).slice(0, 10)}, faskes: ${dup.faskes_tujuan}).`,
                duplicate: true,
                can_override: isMedicOrSuper,
                last_submission: dup,
              },
              { status: 409 },
            );
          }
        }
      }
    }

    const modePemeriksaan: ModePemeriksaan =
      body.mode_pemeriksaan === 'MANUAL' && kategori.izinkan_manual_checklist
        ? 'MANUAL'
        : 'PAKET';

    const paketRaw = Array.isArray(body.paket_pemeriksaan)
      ? body.paket_pemeriksaan.map((p: unknown) => String(p).trim()).filter(Boolean)
      : [];
    const checklistIds = Array.isArray(body.checklist_parameter_ids)
      ? body.checklist_parameter_ids.map((p: unknown) => String(p).trim()).filter(Boolean)
      : [];

    let paket = paketRaw;
    let paketNama = String(body.paket_nama || '').trim();
    let paketVendorId = body.paket_vendor_id ? String(body.paket_vendor_id).trim() : null;
    let parameterTambahan = String(body.parameter_tambahan || '').trim();
    let paketSumber: 'HRA' | 'MANUAL' | 'DEFAULT' =
      modePemeriksaan === 'MANUAL' ? 'MANUAL' : paketRaw.length > 0 ? 'MANUAL' : 'DEFAULT';
    let hraRisiko: number | null = null;
    let hraHazard: string[] = [];

    if (modePemeriksaan === 'PAKET' && paketRaw.length === 0) {
      const jabatanVal = String(body.jabatan || '').trim();
      let hraPaketNames: string[] = [];
      if (kategori.gunakan_hra && jabatanVal) {
        const hazards: HazardRingkas[] = [];
        const { data: hz } = await db
          .from('hra_hazards')
          .select('jenis_pekerjaan,jenis_hazard,sumber_hazard,init_r,res_r,hra_assessments(lokasi_kerja)')
          .ilike('jenis_pekerjaan', `%${jabatanVal}%`)
          .limit(100);
        for (const r of (hz ?? []) as unknown as Record<string, unknown>[]) {
          const assess = (r.hra_assessments ?? {}) as Record<string, unknown>;
          if (site && assess.lokasi_kerja && String(assess.lokasi_kerja).toLowerCase() !== site.toLowerCase()) {
            continue;
          }
          hazards.push({
            jenis_pekerjaan: r.jenis_pekerjaan ? String(r.jenis_pekerjaan) : null,
            jenis_hazard: r.jenis_hazard ? String(r.jenis_hazard) : null,
            sumber_hazard: r.sumber_hazard ? String(r.sumber_hazard) : null,
            init_r: r.init_r == null ? null : Number(r.init_r),
            res_r: r.res_r == null ? null : Number(r.res_r),
          });
        }
        const dariHra = paketMcuDariHra(hazards);
        if (dariHra.sumber === 'HRA') {
          hraPaketNames = dariHra.paket;
          paketSumber = 'HRA';
          hraRisiko = dariHra.risikoTertinggi;
          hraHazard = dariHra.hazardDominan;
        }
      }

      const [paramsRes, matricesRes, vendorPaketsRes] = await Promise.all([
        db.from('master_parameter_mcu').select('*').eq('aktif', true),
        db.from('master_matrix_mcu').select('*').eq('kategori_kode', jenisKode).eq('aktif', true),
        faskesId
          ? db.from('vendor_paket_mcu').select('*').eq('faskes_id', faskesId).eq('aktif', true)
          : Promise.resolve({ data: [] }),
      ]);

      const engine = hitungKebutuhanDanSelisihPaket({
        kategori,
        matrices: (matricesRes.data ?? []) as unknown as MasterMatrixMcu[],
        hraPaketNames,
        allParams: (paramsRes.data ?? []) as unknown as MasterParameterMcu[],
        vendorPakets: (vendorPaketsRes.data ?? []) as unknown as VendorPaketMcu[],
        selectedPaketId: paketVendorId,
        site,
        client: clientName,
        jabatan: jabatanVal,
      });

      if (engine.selectedPaket) {
        paketVendorId = engine.selectedPaket.id;
        if (!paketNama) paketNama = engine.selectedPaket.nama_paket;
        paket = engine.coveredParamNames;
        if (!parameterTambahan && engine.selisihTambahanNames.length > 0) {
          parameterTambahan = engine.selisihTambahanNames.join(', ');
        }
      } else if (engine.requiredParamNames.length > 0) {
        paket = engine.requiredParamNames;
      } else if (Array.isArray(kategori.default_paket_teks) && kategori.default_paket_teks.length > 0) {
        paket = kategori.default_paket_teks;
      }
    }

    const paragraf =
      String(body.paragraf_pendukung || '').trim() ||
      String(kategori.template_paragraf || '').trim();

    const createdByName = await getCallerDisplayName(caller!.userId, caller!.role);
    const usiaNum =
      body.usia !== undefined && body.usia !== null && String(body.usia).trim() !== ''
        ? Number(body.usia)
        : null;

    const isMutasi = Boolean(body.is_mutasi);
    const dokterRujukan = Array.isArray(body.dokter_rujukan)
      ? body.dokter_rujukan.map((d: unknown) => String(d).trim()).filter(Boolean)
      : [];

    const payload = {
      tahun_surat: new Date().getFullYear(),
      jenis_pengantar: jenisKode,
      is_calon_karyawan: isCalon,
      nik_karyawan_enc: nikKaryawan ? encrypt(nikKaryawan) : null,
      nik_karyawan_hash: nikKaryawanHash,
      nik_ktp_enc: nikKtp ? encrypt(nikKtp) : null,
      nik_ktp_hash: nikKtpHash,
      nama_enc: encrypt(nama) || nama,
      jenis_kelamin: String(body.jenis_kelamin || '').trim() || null,
      usia: Number.isFinite(usiaNum) ? usiaNum : null,
      jabatan: String(body.jabatan || '').trim() || null,
      departemen: String(body.departemen || '').trim() || null,
      site,
      client: clientName || null,
      area: areaName || null,
      mcu_record_id: body.mcu_record_id ? String(body.mcu_record_id) : null,
      tgl_mcu:
        body.tgl_mcu && /^\d{4}-\d{2}-\d{2}$/.test(String(body.tgl_mcu))
          ? String(body.tgl_mcu)
          : null,
      faskes_id: faskesId,
      faskes_tujuan: faskes,
      alamat_faskes: alamatFaskes || null,
      metode_pembayaran: metodePembayaran,
      tanggal_rencana: tanggalRencana,
      is_mutasi: isMutasi,
      site_asal: isMutasi ? String(body.site_asal || site).trim() : null,
      site_tujuan: isMutasi ? String(body.site_tujuan || '').trim() : null,
      mode_pemeriksaan: modePemeriksaan,
      paket_vendor_id: paketVendorId,
      paket_nama: paketNama || null,
      paket_pemeriksaan: paket,
      paket_sumber: paketSumber,
      hra_risiko_tertinggi: hraRisiko,
      hra_hazard: hraHazard,
      parameter_tambahan: parameterTambahan || null,
      parameter_abnormal: String(body.parameter_abnormal || '').trim() || null,
      dokter_rujukan: dokterRujukan,
      checklist_parameter_ids: checklistIds,
      paragraf_pendukung: paragraf || null,
      catatan_pic: String(body.catatan_pic || '').trim() || null,
      override_duplikat: overrideDuplikat,
      alasan_override: alasanOverride,
      status: 'MENUNGGU_MEDIC',
      created_by: caller!.userId,
      created_by_name: createdByName,
      created_by_role: caller!.role,
    };

    const { data, error } = await db
      .from('surat_pengantar_mcu')
      .insert(payload)
      .select('*')
      .single();

    if (error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    await writeAudit({
      surat_id: String(data.id),
      action: overrideDuplikat ? 'OVERRIDE_DUPLIKAT' : 'CREATE',
      actor_user_id: caller!.userId,
      actor_name: createdByName,
      actor_role: caller!.role,
      after_data: payload,
    });

    return NextResponse.json({ data: mapRow(data as Record<string, any>) }, { status: 201 });
  } catch (err) {
    console.error('POST /api/surat-pengantar error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan pengajuan surat pengantar' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    if (!caller) return NextResponse.json({ error: 'Sesi login tidak valid' }, { status: 401 });

    const denied = requireServerRole(caller, ROLES_MEDIC);
    if (denied) return denied;

    const legalitas = await checkUserLegalitas(caller!.userId, caller!.role, 'medis_klinis');
    if (!legalitas.allowed) {
      return NextResponse.json({ error: legalitas.message || 'Kewenangan legalitas tidak mencukupi' }, { status: 403 });
    }

    const db = supabase();
    const body = await req.json();
    const id = String(body.id || '').trim();
    const action = String(body.action || '').trim();
    const catatan = String(body.catatan || '').trim() || null;

    if (!id || !action) {
      return NextResponse.json({ error: 'ID dan aksi wajib diisi' }, { status: 400 });
    }

    const { data: existing, error: fetchErr } = await db
      .from('surat_pengantar_mcu')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    if (!existing) {
      return NextResponse.json({ error: 'Pengajuan surat pengantar tidak ditemukan' }, { status: 404 });
    }

    const actorName = await getCallerDisplayName(caller.userId, caller.role);
    const nowIso = new Date().toISOString();

    if (action === 'lengkapi') {
      const updateFields: Record<string, any> = { updated_at: nowIso };
      if (typeof body.paket_nama === 'string') updateFields.paket_nama = body.paket_nama.trim() || null;
      if (typeof body.paket_vendor_id === 'string') updateFields.paket_vendor_id = body.paket_vendor_id.trim() || null;
      if (Array.isArray(body.paket_pemeriksaan)) {
        updateFields.paket_pemeriksaan = body.paket_pemeriksaan.map((p: unknown) => String(p).trim()).filter(Boolean);
      }
      if (typeof body.parameter_tambahan === 'string') updateFields.parameter_tambahan = body.parameter_tambahan.trim() || null;
      if (typeof body.parameter_abnormal === 'string') updateFields.parameter_abnormal = body.parameter_abnormal.trim() || null;
      if (typeof body.catatan_pic === 'string') updateFields.catatan_pic = body.catatan_pic.trim() || null;
      if (Array.isArray(body.dokter_rujukan)) {
        updateFields.dokter_rujukan = body.dokter_rujukan.map((d: unknown) => String(d).trim()).filter(Boolean);
      }
      if (Array.isArray(body.checklist_parameter_ids)) {
        updateFields.checklist_parameter_ids = body.checklist_parameter_ids.map((c: unknown) => String(c).trim()).filter(Boolean);
      }
      if (body.mode_pemeriksaan === 'MANUAL' || body.mode_pemeriksaan === 'PAKET') {
        updateFields.mode_pemeriksaan = body.mode_pemeriksaan;
      }

      const { data: updated, error: updErr } = await db
        .from('surat_pengantar_mcu')
        .update(updateFields)
        .eq('id', id)
        .select('*')
        .single();
      if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

      await writeAudit({
        surat_id: id,
        action: 'UPDATE',
        actor_user_id: caller.userId,
        actor_name: actorName,
        actor_role: caller.role,
        before_data: existing,
        after_data: updated,
      });

      return NextResponse.json({ data: mapRow(updated as Record<string, any>) });
    }

    const isApprove = action === 'medic_approve' || action === 'qshe_approve';
    const isReject = action === 'medic_reject' || action === 'qshe_reject';

    if (isApprove || isReject) {
      if (!isWaitingStatus(String(existing.status))) {
        return NextResponse.json(
          { error: `Pengajuan berstatus ${existing.status}, sudah diproses sebelumnya.` },
          { status: 409 },
        );
      }
      if (isReject && !catatan) {
        return NextResponse.json({ error: 'Catatan alasan penolakan wajib diisi' }, { status: 400 });
      }

      const updateFields: Record<string, any> = {
        qshe_status: isApprove ? 'DISETUJUI' : 'DITOLAK',
        qshe_by: caller.userId,
        qshe_by_name: actorName,
        qshe_at: nowIso,
        qshe_catatan: catatan,
        status: isApprove ? 'DISETUJUI' : 'DITOLAK',
        updated_at: nowIso,
      };

      if (isApprove) {
        const now = new Date();
        const tahunSurat = now.getFullYear();
        const cfg = await getSuratConfig();
        const nextUrut = await getNextNomorUrut(tahunSurat);

        updateFields.tahun_surat = tahunSurat;
        updateFields.nomor_urut = nextUrut;
        updateFields.no_surat = formatNomorSuratPengantar(nextUrut, cfg, now);

        if (typeof body.paket_nama === 'string') updateFields.paket_nama = body.paket_nama.trim() || null;
        if (typeof body.parameter_tambahan === 'string') {
          updateFields.parameter_tambahan = body.parameter_tambahan.trim() || null;
        }
        if (typeof body.parameter_abnormal === 'string') {
          updateFields.parameter_abnormal = body.parameter_abnormal.trim() || null;
        }
        if (typeof body.paragraf_pendukung === 'string' && body.paragraf_pendukung.trim()) {
          updateFields.paragraf_pendukung = body.paragraf_pendukung.trim();
        }
        if (Array.isArray(body.paket_pemeriksaan) && body.paket_pemeriksaan.length > 0) {
          updateFields.paket_pemeriksaan = body.paket_pemeriksaan.map((p: unknown) => String(p).trim()).filter(Boolean);
        }
        if (Array.isArray(body.dokter_rujukan)) {
          updateFields.dokter_rujukan = body.dokter_rujukan.map((d: unknown) => String(d).trim()).filter(Boolean);
        }
        if (Array.isArray(body.checklist_parameter_ids)) {
          updateFields.checklist_parameter_ids = body.checklist_parameter_ids.map((c: unknown) => String(c).trim()).filter(Boolean);
        }
        if (body.mode_pemeriksaan === 'MANUAL' || body.mode_pemeriksaan === 'PAKET') {
          updateFields.mode_pemeriksaan = body.mode_pemeriksaan;
        }
      }

      const { data: updated, error: updErr } = await db
        .from('surat_pengantar_mcu')
        .update(updateFields)
        .eq('id', id)
        .select('*')
        .single();

      if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

      await writeAudit({
        surat_id: id,
        action: isApprove ? 'APPROVE' : 'REJECT',
        actor_user_id: caller.userId,
        actor_name: actorName,
        actor_role: caller.role,
        before_data: existing,
        after_data: updated,
      });

      return NextResponse.json({ data: mapRow(updated as Record<string, any>) });
    }

    return NextResponse.json({ error: 'Aksi tidak dikenal' }, { status: 400 });
  } catch (err) {
    console.error('PATCH /api/surat-pengantar error:', err);
    return NextResponse.json({ error: 'Gagal memproses persetujuan surat pengantar' }, { status: 500 });
  }
}

export async function PUT(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    if (!caller) return NextResponse.json({ error: 'Sesi login tidak valid' }, { status: 401 });

    const db = supabase();
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return NextResponse.json({ error: 'ID surat wajib diisi' }, { status: 400 });

    const { data: existing, error: fetchErr } = await db
      .from('surat_pengantar_mcu')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    if (!existing) return NextResponse.json({ error: 'Data tidak ditemukan' }, { status: 404 });

    const isMedic = ROLES_MEDIC.includes(caller.role as (typeof ROLES_MEDIC)[number]);
    const isOwnerWaiting =
      existing.created_by === caller.userId && isWaitingStatus(String(existing.status));
    if (!isMedic && !isOwnerWaiting) {
      return NextResponse.json(
        { error: 'Anda hanya dapat mengedit pengajuan milik sendiri saat masih menunggu persetujuan' },
        { status: 403 },
      );
    }

    const nama = String(body.nama || '').trim();
    const nikKaryawan = String(body.nik_karyawan || '').trim();
    const nikKtp = String(body.nik_ktp || '').trim();
    const faskes = String(body.faskes_tujuan || '').trim();
    const tanggalRencana = String(body.tanggal_rencana || '').trim();
    const jenis = String(body.jenis_pengantar || '').trim();

    if (!jenis || !nama || (!nikKaryawan && !nikKtp) || !faskes || !/^\d{4}-\d{2}-\d{2}$/.test(tanggalRencana)) {
      return NextResponse.json({ error: 'Data wajib belum lengkap' }, { status: 400 });
    }

    const paketRaw = Array.isArray(body.paket_pemeriksaan)
      ? body.paket_pemeriksaan.map((p: unknown) => String(p).trim()).filter(Boolean)
      : [];
    const usiaNum =
      body.usia !== undefined && body.usia !== null && String(body.usia).trim() !== ''
        ? Number(body.usia)
        : null;
    const isMutasi = Boolean(body.is_mutasi);
    const dokterRujukan = Array.isArray(body.dokter_rujukan)
      ? body.dokter_rujukan.map((d: unknown) => String(d).trim()).filter(Boolean)
      : [];

    const updatePayload = {
      jenis_pengantar: jenis,
      is_calon_karyawan: Boolean(body.is_calon_karyawan) || !nikKaryawan,
      nik_karyawan_enc: nikKaryawan ? encrypt(nikKaryawan) : null,
      nik_karyawan_hash: nikKaryawan ? hashField(nikKaryawan) : null,
      nik_ktp_enc: nikKtp ? encrypt(nikKtp) : null,
      nik_ktp_hash: nikKtp ? hashField(nikKtp) : null,
      nama_enc: encrypt(nama) || nama,
      jenis_kelamin: String(body.jenis_kelamin || '').trim() || null,
      usia: Number.isFinite(usiaNum) ? usiaNum : null,
      jabatan: String(body.jabatan || '').trim() || null,
      departemen: String(body.departemen || '').trim() || null,
      site: String(body.site || existing.site || 'HEAD OFFICE').trim(),
      client: String(body.client || '').trim() || null,
      area: String(body.area || '').trim() || null,
      tgl_mcu:
        body.tgl_mcu && /^\d{4}-\d{2}-\d{2}$/.test(String(body.tgl_mcu))
          ? String(body.tgl_mcu)
          : null,
      faskes_id: body.faskes_id ? String(body.faskes_id).trim() : existing.faskes_id,
      faskes_tujuan: faskes,
      alamat_faskes: String(body.alamat_faskes || '').trim() || null,
      metode_pembayaran: String(body.metode_pembayaran || 'Perusahaan').trim(),
      tanggal_rencana: tanggalRencana,
      is_mutasi: isMutasi,
      site_asal: isMutasi ? String(body.site_asal || '').trim() : null,
      site_tujuan: isMutasi ? String(body.site_tujuan || '').trim() : null,
      mode_pemeriksaan: body.mode_pemeriksaan === 'MANUAL' ? 'MANUAL' : 'PAKET',
      paket_nama: String(body.paket_nama || '').trim() || null,
      paket_pemeriksaan: paketRaw,
      parameter_tambahan: String(body.parameter_tambahan || '').trim() || null,
      parameter_abnormal: String(body.parameter_abnormal || '').trim() || null,
      dokter_rujukan: dokterRujukan,
      paragraf_pendukung: String(body.paragraf_pendukung || '').trim() || null,
      catatan_pic: String(body.catatan_pic || '').trim() || null,
      updated_at: new Date().toISOString(),
    };

    const { data: updated, error } = await db
      .from('surat_pengantar_mcu')
      .update(updatePayload)
      .eq('id', id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const actorName = await getCallerDisplayName(caller.userId, caller.role);
    await writeAudit({
      surat_id: id,
      action: 'UPDATE',
      actor_user_id: caller.userId,
      actor_name: actorName,
      actor_role: caller.role,
      before_data: existing,
      after_data: updated,
    });

    return NextResponse.json({ data: mapRow(updated as Record<string, any>) });
  } catch (err) {
    console.error('PUT /api/surat-pengantar error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui surat pengantar' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    if (!caller) return NextResponse.json({ error: 'Sesi login tidak valid' }, { status: 401 });

    const db = supabase();
    const id = new URL(req.url).searchParams.get('id')?.trim() || '';
    if (!id) return NextResponse.json({ error: 'ID surat wajib diisi' }, { status: 400 });

    const { data: existing, error: fetchErr } = await db
      .from('surat_pengantar_mcu')
      .select('*')
      .eq('id', id)
      .maybeSingle();

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    if (!existing) return NextResponse.json({ error: 'Data tidak ditemukan' }, { status: 404 });

    const isMedic = ROLES_MEDIC.includes(caller.role as (typeof ROLES_MEDIC)[number]);
    const isOwnerWaiting =
      existing.created_by === caller.userId && isWaitingStatus(String(existing.status));
    if (!isMedic && !isOwnerWaiting) {
      return NextResponse.json(
        { error: 'Anda hanya dapat menghapus pengajuan milik sendiri saat masih menunggu persetujuan' },
        { status: 403 },
      );
    }

    const { error } = await db.from('surat_pengantar_mcu').delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });

    const actorName = await getCallerDisplayName(caller.userId, caller.role);
    await writeAudit({
      surat_id: id,
      action: 'DELETE',
      actor_user_id: caller.userId,
      actor_name: actorName,
      actor_role: caller.role,
      before_data: existing,
    });

    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/surat-pengantar error:', err);
    return NextResponse.json({ error: 'Gagal menghapus surat pengantar' }, { status: 500 });
  }
}
