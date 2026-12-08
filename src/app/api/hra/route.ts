// src/app/api/hra/route.ts — Health Hazard Risk Assessment API (FORM/069 Rev.001)
// Murni beroperasi langsung dengan tabel Supabase:
//   - public.hra_assessments
//   - public.hra_hazards
//   - public.hra_mapping_jabatan
import { NextRequest, NextResponse } from 'next/server';
import { ADMIN_ROLES, db, fail, ok, requireCaller } from '@/lib/hc-ergo-server';
import type { HraHazardEntry, LevelRisiko } from '@/lib/hra';
import { getKategoriRisiko, hitungSkorRisiko } from '@/lib/hra';

export const dynamic = 'force-dynamic';

const READ_ROLES = ['superuser', 'administrator', 'manager', 'pic', 'hc'];
const KONTROL_TINGKAT_VALID = new Set([
  'APD',
  'ADMINISTRATIF',
  'ENGINEERING',
  'SUBSTITUSI',
  'ELIMINASI',
  'TIDAK_ADA',
]);

function parseSkor15(val: unknown, label: string): { value: number } | { error: string } {
  const n = Number(val);
  if (!Number.isInteger(n) || n < 1 || n > 5) {
    return { error: `${label} harus berupa bilangan bulat antara 1 sampai 5.` };
  }
  return { value: n };
}

function normalizeKontrolTingkat(val: unknown): string | null {
  const s = String(val ?? 'APD').trim().toUpperCase().replace(/\s+/g, '_');
  return KONTROL_TINGKAT_VALID.has(s) ? s : null;
}

export async function GET(req: NextRequest) {
  const auth = await requireCaller(req, READ_ROLES);
  if ('error' in auth) return auth.error;

  const p = new URL(req.url).searchParams;
  const resource = p.get('resource') || 'hazards';

  try {
    // 1. Resource: Mapping Jabatan ke Risiko (dari tabel `hra_mapping_jabatan`)
    if (resource === 'mapping') {
      const { data, error } = await db
        .from('hra_mapping_jabatan')
        .select('*')
        .order('nomor', { ascending: true })
        .limit(500);

      if (error) {
        return ok([]);
      }
      return ok(data || []);
    }

    // 2. Resource: Dashboard / Ringkasan Metrik
    if (resource === 'dashboard') {
      const { data, error } = await db.from('hra_hazards').select('*').limit(1000);
      const all: HraHazardEntry[] = (!error && data) ? data.map(mapDbToEntry) : [];

      const total = all.length;
      let tinggi = 0;
      let sedang = 0;
      let rendah = 0;
      const perDept: Record<string, number> = {};
      const perJenis: Record<string, number> = {};

      all.forEach((h) => {
        const r = h.init_r;
        if (r >= 15) tinggi++;
        else if (r >= 5) sedang++;
        else rendah++;

        const d = h.departemen || 'LAINNYA';
        perDept[d] = (perDept[d] || 0) + 1;

        const j = h.jenis_hazard || 'Lainnya';
        perJenis[j] = (perJenis[j] || 0) + 1;
      });

      return ok({
        total,
        ringkasan: { tinggi, sedang, rendah },
        perDept,
        perJenis,
      });
    }

    // 3. Resource Default: Fetch Hazards dari tabel `hra_hazards`
    const dept = p.get('dept');
    const hazardType = p.get('hazard');
    const riskLevel = p.get('risk') as LevelRisiko | null;
    const search = (p.get('search') || '').toLowerCase().trim();

    let q = db
      .from('hra_hazards')
      .select('*, hra_assessments(divisi_departemen, lokasi_kerja, no_dokumen)')
      .order('no_urut', { ascending: true })
      .limit(1000);

    if (dept && dept !== 'ALL') {
      q = q.ilike('departemen', dept);
    }

    if (hazardType && hazardType !== 'ALL') {
      q = q.ilike('jenis_hazard', `%${hazardType}%`);
    }

    const { data, error } = await q;
    if (error) {
      return ok([]);
    }

    let items: HraHazardEntry[] = (data || []).map(mapDbToEntry);

    // Filter Kategori Risiko di level data jika diminta
    if (riskLevel && (riskLevel as any) !== 'ALL') {
      items = items.filter((h) => getKategoriRisiko(h.init_r) === riskLevel);
    }

    // Filter Search Text
    if (search) {
      items = items.filter(
        (h) =>
          (h.jenis_pekerjaan || '').toLowerCase().includes(search) ||
          (h.sumber_hazard || '').toLowerCase().includes(search) ||
          (h.kelompok_beresiko || '').toLowerCase().includes(search) ||
          (h.efek_kesehatan || '').toLowerCase().includes(search) ||
          (h.regulasi || '').toLowerCase().includes(search)
      );
    }

    return ok(items);
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Gagal memproses permintaan HRA', 500);
  }
}

function buildValidatedPayload(body: Record<string, unknown>, includeUpdatedAt = false) {
  const pInit = parseSkor15(body.init_p, 'Probabilitas awal (init_p)');
  if ('error' in pInit) return { error: pInit.error };
  const eInit = parseSkor15(body.init_e, 'Efek awal (init_e)');
  if ('error' in eInit) return { error: eInit.error };
  const pRes = parseSkor15(body.res_p, 'Probabilitas residual (res_p)');
  if ('error' in pRes) return { error: pRes.error };
  const eRes = parseSkor15(body.res_e, 'Efek residual (res_e)');
  if ('error' in eRes) return { error: eRes.error };

  const init_p = pInit.value;
  const init_e = eInit.value;
  const init_r = hitungSkorRisiko(init_p, init_e);
  const res_p = pRes.value;
  const res_e = eRes.value;
  const res_r = hitungSkorRisiko(res_p, res_e);
  if (res_r > init_r) {
    return { error: 'Skor risiko residual (res_r) tidak boleh lebih tinggi dari risiko awal (init_r).' };
  }

  const kontrol_tingkat = normalizeKontrolTingkat(body.kontrol_tingkat);
  if (!kontrol_tingkat) {
    return { error: 'Tingkat pengendalian (kontrol_tingkat) tidak valid.' };
  }

  const jenis_pekerjaan = String(body.jenis_pekerjaan || '').trim();
  const sumber_hazard = String(body.sumber_hazard || '').trim();
  const kelompok_berisiko = String(body.kelompok_beresiko ?? body.kelompok_berisiko ?? '').trim();
  const efek_kesehatan = String(body.efek_kesehatan || '').trim();
  if (!jenis_pekerjaan || !sumber_hazard || !kelompok_berisiko || !efek_kesehatan) {
    return { error: 'Jenis pekerjaan, sumber hazard, kelompok berisiko, dan efek kesehatan wajib diisi.' };
  }

  const payload: Record<string, unknown> = {
    departemen: String(body.departemen || 'OPERATION').trim(),
    no_urut: Number(body.nomor_urut) || null,
    jenis_pekerjaan,
    jenis_hazard: String(body.jenis_hazard || 'Fisika').trim(),
    sumber_hazard,
    kelompok_berisiko,
    efek_kesehatan,
    init_p,
    init_e,
    init_r,
    tindakan_pencegahan: String(body.tindakan_pencegahan || '').trim(),
    kontrol_tingkat,
    res_p,
    res_e,
    res_r,
    regulasi: String(body.regulasi || '').trim(),
  };
  if (includeUpdatedAt) payload.updated_at = new Date().toISOString();
  return { payload };
}

export async function POST(req: NextRequest) {
  const auth = await requireCaller(req, ADMIN_ROLES);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const built = buildValidatedPayload(body);
    if ('error' in built) return fail(built.error ?? 'Input HRA tidak valid', 400);

    // Simpan ke Supabase
    const { data, error } = await db
      .from('hra_hazards')
      .insert(built.payload)
      .select()
      .single();

    if (error) {
      return fail(error.message, 500);
    }

    return ok(mapDbToEntry(data));
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Gagal menyimpan entri HRA', 500);
  }
}

export async function PATCH(req: NextRequest) {
  const auth = await requireCaller(req, ADMIN_ROLES);
  if ('error' in auth) return auth.error;

  try {
    const body = await req.json();
    const id = String(body.id || '').trim();
    if (!id) return fail('ID entri HRA wajib diberikan', 400);

    const built = buildValidatedPayload(body, true);
    if ('error' in built) return fail(built.error ?? 'Input HRA tidak valid', 400);

    const { data, error } = await db
      .from('hra_hazards')
      .update(built.payload)
      .eq('id', id)
      .select()
      .single();

    if (error) {
      return fail(error.message, 500);
    }

    return ok(mapDbToEntry(data));
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Gagal memperbarui entri HRA', 500);
  }
}

export async function DELETE(req: NextRequest) {
  const auth = await requireCaller(req, ADMIN_ROLES);
  if ('error' in auth) return auth.error;

  try {
    const p = new URL(req.url).searchParams;
    const id = String(p.get('id') || '').trim();
    if (!id) return fail('ID entri HRA wajib diberikan', 400);

    const { error } = await db.from('hra_hazards').delete().eq('id', id);
    if (error) {
      return fail(error.message, 500);
    }

    return ok({ success: true, deletedId: id });
  } catch (e) {
    return fail(e instanceof Error ? e.message : 'Gagal menghapus entri HRA', 500);
  }
}

/** Helper konversi baris database Supabase ke model HraHazardEntry */
function mapDbToEntry(row: any): HraHazardEntry {
  return {
    id: row.id,
    departemen: row.departemen || row.hra_assessments?.divisi_departemen || 'OPERATION',
    nomor_urut: row.no_urut,
    jenis_pekerjaan: row.jenis_pekerjaan,
    jenis_hazard: row.jenis_hazard,
    sumber_hazard: row.sumber_hazard,
    kelompok_beresiko: row.kelompok_berisiko,
    efek_kesehatan: row.efek_kesehatan,
    init_p: row.init_p,
    init_e: row.init_e,
    init_r: row.init_r,
    tindakan_pencegahan: row.tindakan_pencegahan,
    kontrol_tingkat: row.kontrol_tingkat || 'APD',
    res_p: row.res_p,
    res_e: row.res_e,
    res_r: row.res_r,
    regulasi: row.regulasi,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}
