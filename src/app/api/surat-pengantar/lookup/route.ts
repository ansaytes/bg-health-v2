import { NextRequest, NextResponse } from 'next/server';

import { decrypt, decryptEmployee, hashField } from '@/lib/encryption';
import { integrationAdminClient } from '@/lib/integration-settings';
import { getServerCaller, requireServerRole } from '@/lib/server-auth';
import { sanitizeSearchTerm } from '@/lib/sql-safety';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabase = () => integrationAdminClient();
const ROLES_LOOKUP = ['superuser', 'administrator', 'hc', 'pic', 'manager'] as const;

export async function GET(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_LOOKUP);
    if (denied) return denied;

    const { searchParams } = new URL(req.url);
    const query = (searchParams.get('q') || '').trim();
    if (!query) {
      return NextResponse.json({ error: 'Parameter pencarian NIK / KTP / Nama wajib diisi' }, { status: 400 });
    }

    const db = supabase();
    const qHash = hashField(query);

    const { data: byHash } = await db
      .from('employees')
      .select(
        'id, nik, national_id, nama, gender, job_position, department, site_name, client, area, age, employment_status',
      )
      .or(`nik_hash.eq.${qHash},national_id_hash.eq.${qHash}`)
      .limit(5);

    let rawEmployees = byHash ?? [];
    if (rawEmployees.length === 0) {
      const safeName = sanitizeSearchTerm(query);
      if (safeName.length >= 2) {
        const { data: byName } = await db
          .from('employees')
          .select(
            'id, nik, national_id, nama, gender, job_position, department, site_name, client, area, age, employment_status',
          )
          .ilike('nama', `%${safeName}%`)
          .limit(10);
        rawEmployees = byName ?? [];
      }
    }

    const employees = rawEmployees.map((row) => decryptEmployee(row));

    const { data: cfgRow } = await db
      .from('app_settings')
      .select('value')
      .eq('key', 'surat_pengantar_config')
      .maybeSingle();
    const riwayatHari = Number((cfgRow?.value as Record<string, unknown> | null)?.riwayat_hari) || 30;
    const sinceIso = new Date(Date.now() - riwayatHari * 86400000).toISOString();

    const firstEmp = employees[0];
    const hashCandidates = new Set<string>();
    if (qHash) hashCandidates.add(qHash);
    if (firstEmp?.nik) {
      const h = hashField(String(firstEmp.nik));
      if (h) hashCandidates.add(h);
    }
    if (firstEmp?.national_id) {
      const h = hashField(String(firstEmp.national_id));
      if (h) hashCandidates.add(h);
    }

    const hashList = Array.from(hashCandidates).filter(Boolean);
    let recentSubmissions: Array<{
      id: string;
      no_surat: string | null;
      jenis_pengantar: string;
      faskes_tujuan: string;
      paket_nama: string | null;
      tanggal_rencana: string;
      status: string;
      created_by_name: string | null;
      created_at: string;
      nama: string;
    }> = [];

    if (hashList.length > 0) {
      const orExpr = hashList
        .map((h) => `nik_karyawan_hash.eq.${h},nik_ktp_hash.eq.${h}`)
        .join(',');
      const { data: recRows } = await db
        .from('surat_pengantar_mcu')
        .select(
          'id, no_surat, jenis_pengantar, faskes_tujuan, paket_nama, tanggal_rencana, status, created_by_name, created_at, nama_enc',
        )
        .or(orExpr)
        .gte('created_at', sinceIso)
        .order('created_at', { ascending: false })
        .limit(15);

      recentSubmissions = (recRows ?? []).map((r) => ({
        id: String(r.id),
        no_surat: r.no_surat ? String(r.no_surat) : null,
        jenis_pengantar: String(r.jenis_pengantar),
        faskes_tujuan: String(r.faskes_tujuan || ''),
        paket_nama: r.paket_nama ? String(r.paket_nama) : null,
        tanggal_rencana: String(r.tanggal_rencana || '').slice(0, 10),
        status: String(r.status),
        created_by_name: r.created_by_name ? String(r.created_by_name) : null,
        created_at: String(r.created_at),
        nama: (r.nama_enc ? decrypt(String(r.nama_enc)) : '') || '-',
      }));
    }

    return NextResponse.json({
      found: employees.length > 0,
      employees: employees.map((e) => ({
        id: e.id,
        nik_karyawan: e.nik || '',
        nik_ktp: e.national_id || '',
        nama: e.nama || '',
        jenis_kelamin: e.gender === 'L' ? 'Laki - Laki' : e.gender === 'P' ? 'Perempuan' : e.gender || '',
        jabatan: e.job_position || '',
        departemen: e.department || '',
        site: e.site_name || '',
        client: e.client || '',
        area: e.area || '',
        usia: e.age ?? null,
        employment_status: e.employment_status || 'Aktif',
      })),
      recent_submissions: recentSubmissions,
      riwayat_hari: riwayatHari,
    });
  } catch (err) {
    console.error('GET /api/surat-pengantar/lookup error:', err);
    return NextResponse.json({ error: 'Gagal mencari data karyawan' }, { status: 500 });
  }
}
