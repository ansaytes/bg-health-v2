import { NextRequest, NextResponse } from 'next/server';

import { integrationAdminClient } from '@/lib/integration-settings';
import { getServerCaller, requireServerRole } from '@/lib/server-auth';
import type { SuratPengantarConfig } from '@/lib/surat-pengantar';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabase = () => integrationAdminClient();

const ROLES_READ = ['superuser', 'administrator', 'hc', 'pic', 'manager'] as const;
const ROLES_MANAGE_OPS = ['superuser', 'administrator'] as const;
const ROLES_SUPERUSER = ['superuser'] as const;

type MasterEntity =
  | 'faskes'
  | 'paket'
  | 'kategori'
  | 'matrix'
  | 'parameter'
  | 'dokter'
  | 'config';

const DEFAULT_CONFIG_FALLBACK: SuratPengantarConfig = {
  nomor_prefix: 'MC',
  nomor_kode_perusahaan: 'QSHE-BDM',
  nomor_kode_lokasi: 'HO',
  riwayat_hari: 30,
  metode_pembayaran: ['Perusahaan', 'Mandiri', 'BPJS'],
  template_wa:
    'Halo {pemohon}, Surat Pengantar MCU untuk {nama} (NIK: {nik}) kategori {kategori} di {faskes} nomor {no_surat} telah terbit. {link}',
};

export async function GET(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_READ);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const includeInactive =
      searchParams.get('include_inactive') === '1' &&
      (caller!.role === 'superuser' || caller!.role === 'administrator');

    const db = supabase();

    const qFaskes = db.from('master_faskes_mcu').select('*').order('urutan').order('nama');
    const qPaket = db.from('vendor_paket_mcu').select('*').order('urutan').order('nama_paket');
    const qKategori = db.from('master_kategori_mcu').select('*').order('urutan').order('nama_label');
    const qMatrix = db.from('master_matrix_mcu').select('*').order('urutan').order('nama_matrix');
    const qParam = db
      .from('master_parameter_mcu')
      .select('*')
      .order('urutan')
      .order('kategori_utama')
      .order('nama_parameter');
    const qDokter = db.from('master_dokter_rujukan').select('*').order('urutan').order('nama_gelar');
    const qConfig = db.from('app_settings').select('value').eq('key', 'surat_pengantar_config').maybeSingle();
    const qEmpSites = db.from('employees').select('site_name, client').limit(2000);
    const qMpSites = db.from('man_power').select('jobsite').limit(500);

    if (!includeInactive) {
      qFaskes.eq('aktif', true);
      qPaket.eq('aktif', true);
      qKategori.eq('aktif', true);
      qMatrix.eq('aktif', true);
      qParam.eq('aktif', true);
      qDokter.eq('aktif', true);
    }

    const [
      faskesRes,
      paketRes,
      kategoriRes,
      matrixRes,
      paramRes,
      dokterRes,
      configRes,
      empSitesRes,
      mpSitesRes,
    ] = await Promise.all([
      qFaskes,
      qPaket,
      qKategori,
      qMatrix,
      qParam,
      qDokter,
      qConfig,
      qEmpSites,
      qMpSites,
    ]);

    const siteSet = new Set<string>();
    const clientSet = new Set<string>();
    for (const r of (empSitesRes.data ?? []) as Array<{ site_name?: string; client?: string }>) {
      if (r.site_name?.trim()) siteSet.add(r.site_name.trim());
      if (r.client?.trim()) clientSet.add(r.client.trim());
    }
    for (const r of (mpSitesRes.data ?? []) as Array<{ jobsite?: string }>) {
      if (r.jobsite?.trim()) siteSet.add(r.jobsite.trim());
    }

    const rawCfg = (configRes.data?.value ?? {}) as Partial<SuratPengantarConfig>;
    const config: SuratPengantarConfig = {
      nomor_prefix: String(rawCfg.nomor_prefix || DEFAULT_CONFIG_FALLBACK.nomor_prefix),
      nomor_kode_perusahaan: String(
        rawCfg.nomor_kode_perusahaan || DEFAULT_CONFIG_FALLBACK.nomor_kode_perusahaan,
      ),
      nomor_kode_lokasi: String(
        rawCfg.nomor_kode_lokasi || DEFAULT_CONFIG_FALLBACK.nomor_kode_lokasi,
      ),
      riwayat_hari: Number(rawCfg.riwayat_hari) > 0 ? Number(rawCfg.riwayat_hari) : 30,
      metode_pembayaran:
        Array.isArray(rawCfg.metode_pembayaran) && rawCfg.metode_pembayaran.length > 0
          ? rawCfg.metode_pembayaran.map((x) => String(x).trim()).filter(Boolean)
          : DEFAULT_CONFIG_FALLBACK.metode_pembayaran,
      template_wa: String(rawCfg.template_wa || DEFAULT_CONFIG_FALLBACK.template_wa),
    };

    return NextResponse.json({
      faskes: faskesRes.data ?? [],
      pakets: paketRes.data ?? [],
      kategoris: kategoriRes.data ?? [],
      matrices: matrixRes.data ?? [],
      parameters: paramRes.data ?? [],
      dokters: dokterRes.data ?? [],
      sites: Array.from(siteSet).sort((a, b) => a.localeCompare(b)),
      clients: Array.from(clientSet).sort((a, b) => a.localeCompare(b)),
      config,
    });
  } catch (err) {
    console.error('GET /api/surat-pengantar/master error:', err);
    return NextResponse.json({ error: 'Gagal memuat master data Surat Pengantar' }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_MANAGE_OPS);
    if (denied) return denied;

    const body = await req.json();
    const entity = String(body.entity || '') as MasterEntity;
    const action = String(body.action || 'create');
    const data = (body.data ?? {}) as Record<string, unknown>;
    const db = supabase();

    if (entity === 'kategori' || entity === 'parameter' || entity === 'config') {
      const superOnly = requireServerRole(caller, ROLES_SUPERUSER);
      if (superOnly) return superOnly;
    }

    if (entity === 'config') {
      const { data: saved, error } = await db
        .from('app_settings')
        .upsert(
          {
            key: 'surat_pengantar_config',
            value: data,
            updated_at: new Date().toISOString(),
            updated_by: caller!.userId,
          },
          { onConflict: 'key' },
        )
        .select('value')
        .single();
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ data: saved?.value });
    }

    if (action === 'bulk_import' && (entity === 'matrix' || entity === 'paket')) {
      const rows = Array.isArray(body.rows) ? (body.rows as Record<string, unknown>[]) : [];
      if (rows.length === 0) {
        return NextResponse.json({ error: 'Tidak ada baris data untuk diimpor' }, { status: 400 });
      }
      const table = entity === 'matrix' ? 'master_matrix_mcu' : 'vendor_paket_mcu';
      const { data: inserted, error } = await db.from(table).insert(rows).select('*');
      if (error) return NextResponse.json({ error: error.message }, { status: 500 });
      return NextResponse.json({ data: inserted, count: inserted?.length ?? 0 }, { status: 201 });
    }

    const tableMap: Record<Exclude<MasterEntity, 'config'>, string> = {
      faskes: 'master_faskes_mcu',
      paket: 'vendor_paket_mcu',
      kategori: 'master_kategori_mcu',
      matrix: 'master_matrix_mcu',
      parameter: 'master_parameter_mcu',
      dokter: 'master_dokter_rujukan',
    };

    const table = tableMap[entity as Exclude<MasterEntity, 'config'>];
    if (!table) {
      return NextResponse.json({ error: 'Entity master tidak valid' }, { status: 400 });
    }

    const { data: created, error } = await db.from(table).insert(data).select('*').single();
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ data: created }, { status: 201 });
  } catch (err) {
    console.error('POST /api/surat-pengantar/master error:', err);
    return NextResponse.json({ error: 'Gagal menyimpan data master' }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_MANAGE_OPS);
    if (denied) return denied;

    const body = await req.json();
    const entity = String(body.entity || '') as Exclude<MasterEntity, 'config'>;
    const id = String(body.id || '').trim();
    const data = (body.data ?? {}) as Record<string, unknown>;

    if (!id) return NextResponse.json({ error: 'ID wajib diisi' }, { status: 400 });
    if (entity === 'kategori' || entity === 'parameter') {
      const superOnly = requireServerRole(caller, ROLES_SUPERUSER);
      if (superOnly) return superOnly;
    }

    const tableMap: Record<Exclude<MasterEntity, 'config'>, string> = {
      faskes: 'master_faskes_mcu',
      paket: 'vendor_paket_mcu',
      kategori: 'master_kategori_mcu',
      matrix: 'master_matrix_mcu',
      parameter: 'master_parameter_mcu',
      dokter: 'master_dokter_rujukan',
    };
    const table = tableMap[entity];
    if (!table) return NextResponse.json({ error: 'Entity master tidak valid' }, { status: 400 });

    const { data: updated, error } = await supabase()
      .from(table)
      .update({ ...data, updated_at: new Date().toISOString() })
      .eq('id', id)
      .select('*')
      .single();

    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ data: updated });
  } catch (err) {
    console.error('PATCH /api/surat-pengantar/master error:', err);
    return NextResponse.json({ error: 'Gagal memperbarui data master' }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_SUPERUSER);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const entity = String(searchParams.get('entity') || '') as Exclude<MasterEntity, 'config'>;
    const id = String(searchParams.get('id') || '').trim();

    if (!id) return NextResponse.json({ error: 'ID wajib diisi' }, { status: 400 });

    const tableMap: Record<Exclude<MasterEntity, 'config'>, string> = {
      faskes: 'master_faskes_mcu',
      paket: 'vendor_paket_mcu',
      kategori: 'master_kategori_mcu',
      matrix: 'master_matrix_mcu',
      parameter: 'master_parameter_mcu',
      dokter: 'master_dokter_rujukan',
    };
    const table = tableMap[entity];
    if (!table) return NextResponse.json({ error: 'Entity master tidak valid' }, { status: 400 });

    const { error } = await supabase().from(table).delete().eq('id', id);
    if (error) return NextResponse.json({ error: error.message }, { status: 500 });
    return NextResponse.json({ success: true });
  } catch (err) {
    console.error('DELETE /api/surat-pengantar/master error:', err);
    return NextResponse.json({ error: 'Gagal menghapus data master' }, { status: 500 });
  }
}
