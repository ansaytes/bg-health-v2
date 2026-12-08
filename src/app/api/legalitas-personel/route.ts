import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';

export const dynamic = 'force-dynamic';

const ROLES_BACA = ['superuser', 'administrator', 'manager', 'pic'];
const ROLES_TULIS = ['superuser', 'administrator', 'pic'];

const belumAdaTabel = (pesan: string) =>
  /42P01|PGRST205|does not exist|schema cache|Could not find the table/i.test(pesan);

function hitungStatusBerlaku(tanggalBerlaku: string): {
  status: 'aktif' | 'mendekati' | 'kedaluwarsa';
  sisaHari: number;
} {
  const t = new Date(`${tanggalBerlaku}T00:00:00`).getTime();
  const sekarang = new Date().setHours(0, 0, 0, 0);
  const sisaHari = Math.ceil((t - sekarang) / 86_400_000);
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
  if (caller.role === 'pic' && !caller.site) {
    return NextResponse.json({ error: 'Site PIC belum ditetapkan.' }, { status: 403 });
  }
  const site = caller.role === 'pic' ? caller.site! : siteParam;

  const client = adminClient();
  let q = client
    .from('personel_legalitas')
    .select('*')
    .eq('aktif', true)
    .order('tanggal_berlaku', { ascending: true });

  if (site) q = q.eq('site', site);

  const [{ data, error }, { data: userProfs }] = await Promise.all([
    q,
    client
      .from('user_profiles')
      .select('user_id, username, full_name, role, site')
      .in('role', ['superuser', 'administrator'])
      .order('full_name'),
  ]);
  if (error) {
    if (belumAdaTabel(error.message)) {
      return NextResponse.json({
        success: true,
        tabelSiap: false,
        data: [],
        ringkasan: { total: 0, aktif: 0, mendekati: 0, kedaluwarsa: 0 },
        catatan: 'Tabel personel_legalitas belum tersedia di database.',
      });
    }
    return NextResponse.json({ error: 'Gagal membaca legalitas personel.' }, { status: 500 });
  }

  const rows = ((data ?? []) as Record<string, unknown>[]).map((r) => {
    const tgl = String(r.tanggal_berlaku ?? '').slice(0, 10);
    const meta = hitungStatusBerlaku(tgl);
    return {
      id: String(r.id),
      userId: r.user_id ? String(r.user_id) : null,
      nama: String(r.nama ?? ''),
      peran: String(r.peran ?? ''),
      site: String(r.site ?? ''),
      jenisSertifikat: String(r.jenis_sertifikat ?? ''),
      nomorDokumen: String(r.nomor_dokumen ?? ''),
      penerbit: r.penerbit ? String(r.penerbit) : null,
      tanggalTerbit: r.tanggal_terbit ? String(r.tanggal_terbit).slice(0, 10) : null,
      tanggalBerlaku: tgl,
      catatan: r.catatan ? String(r.catatan) : null,
      ...meta,
    };
  });

  return NextResponse.json({
    success: true,
    tabelSiap: true,
    data: rows,
    users: (userProfs ?? []).map((u) => ({
      userId: String(u.user_id),
      label: `${u.full_name || u.username} (${u.role}${u.site ? ` - ${u.site}` : ''})`,
    })),
    ringkasan: {
      total: rows.length,
      aktif: rows.filter((x) => x.status === 'aktif').length,
      mendekati: rows.filter((x) => x.status === 'mendekati').length,
      kedaluwarsa: rows.filter((x) => x.status === 'kedaluwarsa').length,
    },
  });
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const body = await req.json().catch(() => ({}));
  const nama = String(body?.nama ?? '').trim();
  const peran = String(body?.peran ?? '').trim();
  const site = caller.role === 'pic' ? (caller.site || '') : String(body?.site ?? '').trim();
  const jenisSertifikat = String(body?.jenisSertifikat ?? '').trim();
  const nomorDokumen = String(body?.nomorDokumen ?? '').trim();
  const tanggalBerlaku = String(body?.tanggalBerlaku ?? '').slice(0, 10);

  if (!nama || !peran || !site || !jenisSertifikat || !nomorDokumen) {
    return NextResponse.json({ error: 'Nama, peran, site, jenis sertifikat, dan nomor dokumen wajib diisi.' }, { status: 400 });
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(tanggalBerlaku)) {
    return NextResponse.json({ error: 'Tanggal berlaku wajib diisi (YYYY-MM-DD).' }, { status: 400 });
  }

  const { error } = await adminClient()
    .from('personel_legalitas')
    .insert({
      user_id: body?.userId ? String(body.userId).trim() : null,
      nama,
      peran,
      site,
      jenis_sertifikat: jenisSertifikat,
      nomor_dokumen: nomorDokumen,
      penerbit: String(body?.penerbit ?? '').trim() || null,
      tanggal_terbit: /^\d{4}-\d{2}-\d{2}$/.test(String(body?.tanggalTerbit ?? ''))
        ? String(body.tanggalTerbit).slice(0, 10)
        : null,
      tanggal_berlaku: tanggalBerlaku,
      catatan: String(body?.catatan ?? '').trim() || null,
      aktif: true,
    });

  if (error) {
    return NextResponse.json({ error: error.message || 'Gagal menyimpan legalitas personel.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}

export async function DELETE(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }
  const id = req.nextUrl.searchParams.get('id')?.trim();
  if (!id) return NextResponse.json({ error: 'ID wajib diisi.' }, { status: 400 });

  const { error } = await adminClient()
    .from('personel_legalitas')
    .update({ aktif: false })
    .eq('id', id);

  if (error) {
    return NextResponse.json({ error: 'Gagal menghapus data legalitas.' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
