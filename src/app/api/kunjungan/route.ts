import { NextRequest, NextResponse } from 'next/server';
import { integrationAdminClient } from '@/lib/integration-settings';
import { getServerCaller, STAFF_ROLES, requireServerRole } from '@/lib/server-auth';
import { potongStokResepKunjungan, type HasilDispensasi } from '@/lib/inventory-dispense';
import { proteksiDiagnosaUntukRole } from '@/lib/kunjungan-pdp';
import { orEq, orContains, containsPattern } from '@/lib/sql-safety';

const READ_ROLES = STAFF_ROLES;

/* ═══════════════════════════════════
   GET — Fetch kunjungan_berobat with filters
   Query params: ?jobsite=&bulan=&tahun=&rujuk_rs=true
   ═══════════════════════════════════ */
export async function GET(request: NextRequest) {
  try {
    const caller = await getServerCaller(request);
    const denied = requireServerRole(caller, READ_ROLES);
    if (denied) return denied;
    if (caller!.role === 'pic' && !caller!.site) {
      return NextResponse.json({ success: false, error: 'Site PIC belum ditetapkan' }, { status: 403 });
    }
    const supabase = integrationAdminClient();
    const { searchParams } = new URL(request.url);
    const jobsite = searchParams.get('jobsite') || '';
    const bulan = searchParams.get('bulan') || '';
    const tahun = searchParams.get('tahun') || '';
    const rujukRs = searchParams.get('rujuk_rs') || '';
    const nik = searchParams.get('nik') || '';
    const nama = searchParams.get('nama') || '';
    const limit = searchParams.get('limit') ? parseInt(searchParams.get('limit')!, 10) : 0;

    let query = supabase.from('kunjungan_berobat').select('*').order('tanggal', { ascending: false });

    if (nik && nama) {
      const condNik = orEq('nik', nik);
      const condNama = orContains('nama', nama);
      if (condNama) {
        query = query.or(`${condNik},${condNama}`);
      } else {
        query = query.eq('nik', nik);
      }
    } else if (nik) {
      query = query.eq('nik', nik);
    } else if (nama) {
      const pattern = containsPattern(nama);
      if (pattern) query = query.ilike('nama', pattern);
    }
    if (limit > 0) {
      query = query.limit(limit);
    }

    if (caller!.role === 'pic') {
      if (jobsite && jobsite !== 'All Site' && jobsite !== 'all'
        && jobsite.toLowerCase() !== caller!.site!.toLowerCase()) {
        return NextResponse.json({ success: false, error: 'PIC hanya dapat melihat site sendiri' }, { status: 403 });
      }
      query = query.eq('jobsite', caller!.site);
    }
    if (jobsite && jobsite !== 'All Site' && jobsite !== 'all') {
      query = query.eq('jobsite', jobsite);
    }
    if (bulan && bulan !== '0' && bulan !== 'all' && bulan !== 'Semua') {
      const monthNum = parseInt(bulan, 10);
      const y = tahun && tahun !== 'all' && tahun !== 'Semua' ? tahun : '2026';
      const mStr = String(monthNum).padStart(2, '0');
      const lastDay = new Date(parseInt(y, 10), monthNum, 0).getDate();
      query = query.gte('tanggal', `${y}-${mStr}-01`).lte('tanggal', `${y}-${mStr}-${String(lastDay).padStart(2, '0')}`);
    } else if (tahun && tahun !== 'all' && tahun !== 'Semua') {
      query = query.gte('tanggal', `${tahun}-01-01`).lte('tanggal', `${tahun}-12-31`);
    }
    if (rujukRs === 'true') {
      query = query.eq('rujuk_rs', true);
    }

    const { data, error } = await query;

    if (error) {
      console.error('[Kunjungan] Failed to read visit records:', error.code);
      return NextResponse.json({ success: false, error: 'Gagal mengambil data kunjungan.' }, { status: 500 });
    }

    const sanitizedData = (data || []).map((row) => {
      if (caller!.role === 'manager') {
        return {
          ...row,
          diagnosa: proteksiDiagnosaUntukRole(String(row.diagnosa ?? ''), caller!.role),
        };
      }
      return row;
    });

    return NextResponse.json({ success: true, data: sanitizedData });
  } catch {
    return NextResponse.json({ success: false, error: 'Gagal mengambil data kunjungan.' }, { status: 500 });
  }
}

/* ═══════════════════════════════════
   POST — Insert new kunjungan_berobat
   ═══════════════════════════════════ */
export async function POST(request: NextRequest) {
  try {
    const caller = await getServerCaller(request);
    const denied = requireServerRole(caller, STAFF_ROLES);
    if (denied) return denied;
    const body: unknown = await request.json();
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return NextResponse.json({ success: false, error: 'Body permintaan tidak valid.' }, { status: 400 });
    }
    const input = body as Record<string, unknown>;
    const { nik, nama, departemen, jobsite, tanggal, diagnosa, jenis_obat, absen, rujuk_rs, nama_rs, usia, jk, jabatan, keluhan, kategori } = input;

    // NIK is optional (e.g. for new hires or interns not yet registered in employee table)
    if (typeof nama !== 'string' || !nama.trim() || typeof jobsite !== 'string' || !jobsite.trim()
      || typeof tanggal !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(tanggal)) {
      return NextResponse.json(
        { success: false, error: 'Nama, Jobsite, dan Tanggal wajib diisi' },
        { status: 400 }
      );
    }
    if (!['Umum', 'Kecelakaan Kerja', 'Penyakit Akibat Kerja'].includes(String(kategori))) {
      return NextResponse.json({ success: false, error: 'Kategori kunjungan tidak valid.' }, { status: 400 });
    }
    if (caller!.role === 'pic'
      && (!caller!.site || String(jobsite).trim().toLowerCase() !== caller!.site.trim().toLowerCase())) {
      return NextResponse.json({ success: false, error: 'PIC hanya dapat mencatat kunjungan di site sendiri' }, { status: 403 });
    }

    const rujukRsBool = rujuk_rs === 'Ya' || rujuk_rs === true;
    const isMedevacBool = rujukRsBool && (input.is_medevac === true || input.is_medevac === 'Ya');

    const row = {
      nik: nik && String(nik).trim() ? String(nik).trim() : null,
      nama: String(nama).trim(),
      departemen: departemen || null,
      jobsite: String(jobsite).trim(),
      tanggal,
      kategori,
      diagnosa: diagnosa || null,
      jenis_obat: jenis_obat || null,
      izin_absen: absen === 'Ya' || absen === true,
      rujuk_rs: rujukRsBool,
      is_medevac: isMedevacBool,
      nama_rs: nama_rs || null,
      usia: usia ? parseInt(String(usia), 10) || null : null,
      jk: jk || null,
      jabatan: jabatan || null,
      keluhan: keluhan || null,
      created_by: caller!.userId,
      created_by_role: caller!.role,
      updated_by: caller!.userId,
      updated_by_role: caller!.role,
    };

    let { data, error } = await integrationAdminClient().from('kunjungan_berobat').insert(row).select();
    if (error && /is_medevac|42703/i.test(error.message)) {
      const { is_medevac: _omit, ...fallbackRow } = row;
      void _omit;
      ({ data, error } = await integrationAdminClient().from('kunjungan_berobat').insert(fallbackRow).select());
    }

    if (error) {
      console.error('[Kunjungan] Failed to save visit record:', error.code);
      return NextResponse.json({ success: false, error: 'Gagal menyimpan data kunjungan.' }, { status: 500 });
    }

    const kunjunganId = data?.[0]?.id;
    let dispenseResult: HasilDispensasi | null = null;
    if (kunjunganId && row.jenis_obat) {
      try {
        dispenseResult = await potongStokResepKunjungan(
          integrationAdminClient(),
          kunjunganId,
          row.nama,
          row.jenis_obat
        );
      } catch (dispenseErr) {
        console.error('[Kunjungan] Stock deduction error:', dispenseErr);
      }
    }

    return NextResponse.json({
      success: true,
      message: 'Data kunjungan berhasil disimpan',
      data,
      dispense: dispenseResult,
    });
  } catch {
    return NextResponse.json({ success: false, error: 'Gagal menyimpan data kunjungan.' }, { status: 500 });
  }
}
