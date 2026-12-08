import { NextRequest, NextResponse } from 'next/server';

import { adminClient, getCaller } from '@/lib/questionnaire-store';
import {
  FREKUENSI_HARI_BAWAAN,
  JENIS_INSPEKSI_LIST,
  JENIS_META,
  frekuensiUntukJenis,
  periodeBulan,
  statusEfektif,
  tanggalISO,
  tanggalRencanaPeriode,
  type JenisInspeksi,
} from '@/lib/inspeksi-program';

export const dynamic = 'force-dynamic';

/**
 * GET/POST /api/inspeksi/jadwal — RENCANA dan REALISASI inspeksi.
 *
 * GET  ?periode=YYYY-MM&site=X          daftar jadwal
 * POST { aksi: 'generate', periode }    buat jadwal periode dari katalog objek
 * POST { aksi: 'selesai', id, ... }     tandai satu jadwal selesai
 * POST { aksi: 'batal', id }            batalkan satu jadwal
 * POST { aksi: 'tambah', ... }          tambah jadwal manual
 *
 * Akses: superuser, administrator, manager (baca+tulis), pic (site sendiri).
 */
const ROLES = ['superuser', 'administrator', 'manager', 'pic'];
const ROLES_TULIS = ['superuser', 'administrator', 'manager', 'pic'];

const TABEL_SIAP_PESAN =
  'Tabel program inspeksi belum tersedia di database.';

/** Katalog objek yang bisa dijadwalkan, per jenis inspeksi. */
const SUMBER_OBJEK: Record<JenisInspeksi, { tabel: string; kolom: string[]; jenisKolom?: string } | null> = {
  sarana_klinik: { tabel: 'sarana_katalog', kolom: ['id', 'nama'] },
  sanitasi: null, // objek sanitasi = area, tidak dari katalog
  p3k: { tabel: 'p3k_katalog', kolom: ['id', 'nama'] },
  ambulans: { tabel: 'ambulans_katalog', kolom: ['id', 'nama'] },
  ergonomi: { tabel: 'ergonomi_sarana_katalog', kolom: ['id', 'nama'] },
  kalibrasi: { tabel: 'sarana_katalog', kolom: ['id', 'nama'], jenisKolom: 'perlu_kalibrasi' },
  gizi_kerja: null, // objek gizi = kantin/vendor, diisi manual
};

function sitePIC(caller: { role?: string | null; site?: string | null }) {
  return caller.role === 'pic' ? (caller.site ?? null) : null;
}

export async function GET(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const client = adminClient();
  const params = req.nextUrl.searchParams;
  const periode = params.get('periode')?.trim() || periodeBulan();
  const siteParam = params.get('site')?.trim() || '';
  const jenisFilter = params.get('jenis')?.trim() || '';
  const statusFilter = params.get('status')?.trim() || '';
  const semuaPeriode = params.get('semua_periode') === '1' || statusFilter === 'menunggu_persetujuan';
  const fokusSite = sitePIC(caller) || siteParam;

  let query = client
    .from('inspeksi_jadwal')
    .select('*')
    .order('tanggal_rencana', { ascending: true });

  if (!semuaPeriode) {
    query = query.eq('periode', periode);
  }
  if (statusFilter) {
    query = query.eq('status', statusFilter);
  }
  if (fokusSite) query = query.eq('site', fokusSite);
  if (jenisFilter) query = query.eq('jenis', jenisFilter);

  const { data, error } = await query;
  if (error) {
    // Kode 42P01 = tabel belum ada; PGRST205 = tidak ada di cache skema.
    const belumAda = /42P01|PGRST205|does not exist|schema cache/i.test(
      `${error.code ?? ''} ${error.message ?? ''}`,
    );
    if (belumAda) return NextResponse.json({ success: true, tabelSiap: false, catatan: TABEL_SIAP_PESAN, jadwal: [] });
    return NextResponse.json({ error: error.message }, { status: 500 });
  }

  // `petugas` disimpan sebagai user id. Nama dibaca dari user_profiles supaya
  // tabel dan dashboard menampilkan orang, bukan UUID. Kegagalan lookup
  // tidak menggagalkan halaman — id tetap ditampilkan apa adanya.
  const idPetugas = [...new Set((data ?? []).map(b => String(b.petugas ?? '').trim()).filter(Boolean))];
  const namaPetugas = new Map<string, string>();
  if (idPetugas.length) {
    const { data: profil } = await client
      .from('user_profiles')
      .select('user_id,username,full_name')
      .in('user_id', idPetugas);
    for (const pr of profil ?? []) {
      const nama = String(pr.full_name ?? '').trim() || String(pr.username ?? '').trim();
      if (nama) namaPetugas.set(String(pr.user_id), nama);
    }
  }

  const daftar = (data ?? []).map(b => ({
    ...b,
    status_efektif: statusEfektif(b),
    petugas_nama: b.petugas ? (namaPetugas.get(String(b.petugas)) ?? String(b.petugas)) : null,
  }));

  return NextResponse.json({
    success: true,
    tabelSiap: true,
    periode,
    daftarSite: [...new Set(daftar.map(b => String(b.site ?? '')).filter(Boolean))].sort(),
    jenis: JENIS_META,
    jadwal: daftar,
    ringkas: {
      target: daftar.length,
      selesai: daftar.filter(b => b.status_efektif === 'selesai').length,
      terlewat: daftar.filter(b => b.status_efektif === 'terlewat').length,
    },
  });
}

export async function POST(req: NextRequest) {
  const caller = await getCaller(req);
  if (!caller || !ROLES_TULIS.includes(String(caller.role))) {
    return NextResponse.json({ error: 'Akses ditolak' }, { status: 403 });
  }

  const client = adminClient();
  const body = await req.json().catch(() => ({}));
  const aksi = String(body?.aksi ?? '').trim();
  const picSite = sitePIC(caller);

  try {
    if (aksi === 'generate') {
      const periode = String(body?.periode ?? '').trim() || periodeBulan();
      const siteTarget = picSite || String(body?.site ?? '').trim();
      const jenisList = (Array.isArray(body?.jenis) && body.jenis.length
        ? body.jenis
        : JENIS_INSPEKSI_LIST) as JenisInspeksi[];

      if (!siteTarget) {
        return NextResponse.json({ error: 'Site wajib dipilih untuk membuat rencana inspeksi.' }, { status: 400 });
      }

      const dibuat: Record<string, unknown>[] = [];

      for (const jenis of jenisList) {
        if (!JENIS_META[jenis]) continue;

        let objek: { id: string; nama: string }[] = [];

        if (jenis === 'sarana_klinik') {
          objek = [{ id: 'klinik', nama: 'Inspeksi Sarana & Prasarana Klinik' }];
        } else if (jenis === 'p3k') {
          // Jadwal Kotak P3K dibuat per lokasi kotak di site tersebut
          const { data: p3kRows } = await client
            .from('p3k_site')
            .select('lokasi')
            .eq('site', siteTarget);
          const lokasiSet = new Set(
            (p3kRows ?? [])
              .map(r => String(r.lokasi ?? '').trim())
              .filter(Boolean),
          );
          const daftarLokasi = lokasiSet.size > 0
            ? [...lokasiSet]
            : ['Workshop', 'Kantor Utama', 'Mess', 'Warehouse'];
          objek = daftarLokasi.map(lok => ({
            id: `p3k:${lok}`,
            nama: `Inspeksi Kotak P3K - ${lok}`,
          }));
        } else if (jenis === 'ambulans') {
          // Jadwal Ambulans dibuat per unit ambulans di site tersebut
          const { data: ambRows } = await client
            .from('ambulans_unit')
            .select('unit')
            .eq('site', siteTarget);
          const unitSet = new Set(
            (ambRows ?? [])
              .map(r => String(r.unit ?? '').trim())
              .filter(Boolean),
          );
          const daftarUnit = unitSet.size > 0 ? [...unitSet] : ['AMB-01'];
          objek = daftarUnit.map(u => ({
            id: `amb:${u}`,
            nama: `Inspeksi Kelaikan Ambulans - ${u}`,
          }));
        } else if (jenis === 'ergonomi') {
          objek = [{ id: 'ergonomi', nama: 'Inspeksi Sarana Ergonomi Kerja' }];
        } else if (jenis === 'sanitasi') {
          // Higiene & Sanitasi mencakup fasilitas (bukan kantin). Gizi kerja
          // dipisah agar penanggung jawab temuan tidak tercampur.
          objek = [{ id: 'sanitasi', nama: 'Inspeksi Higiene & Sanitasi Fasilitas' }];
        } else if (jenis === 'gizi_kerja') {
          // Objek gizi = kantin/vendor yang terdaftar pada inspeksi jasaboga.
          const { data: giziRows } = await client
            .from('gizi_inspeksi_jasaboga')
            .select('vendor,nama_kantin')
            .eq('site', siteTarget)
            .order('tanggal', { ascending: false })
            .limit(200);
          const kantinSet = new Set<string>();
          for (const g of giziRows ?? []) {
            const label = [String(g.vendor ?? '').trim(), String(g.nama_kantin ?? '').trim()]
              .filter(Boolean).join(' / ');
            if (label) kantinSet.add(label);
          }
          objek = kantinSet.size > 0
            ? [...kantinSet].map(k => ({ id: `gizi:${k}`, nama: `Inspeksi Jasaboga - ${k}` }))
            : [{ id: 'gizi', nama: 'Inspeksi Jasaboga & Gizi Kerja' }];
        } else if (jenis === 'kalibrasi') {
          // Hanya alat medis utama yang wajib dikalibrasi berkala (tahunan)
          const { data: kalibrasiItems } = await client
            .from('sarana_katalog')
            .select('id,nama')
            .eq('perlu_kalibrasi', true);
          objek = (kalibrasiItems ?? []).map((k: Record<string, unknown>) => ({
            id: `kalibrasi:${k.id}`,
            nama: `Uji Kalibrasi - ${k.nama}`,
          }));
        }

        if (objek.length === 0) continue;

        const frekuensi = frekuensiUntukJenis(jenis, body?.frekuensi_hari);
        const tanggalRencana = tanggalRencanaPeriode(periode, frekuensi);
        if (tanggalRencana.length === 0) continue;

        for (const o of objek) {
          for (const tanggal of tanggalRencana) {
            dibuat.push({
              jenis,
              site: siteTarget,
              objek_id: o.id,
              objek_nama: o.nama,
              periode,
              tanggal_rencana: tanggal,
              status: 'rencana',
              frekuensi_hari: frekuensi,
            });
          }
        }
      }

      if (dibuat.length === 0) {
        return NextResponse.json({ error: 'Tidak ada objek yang bisa dijadwalkan untuk site ini.' }, { status: 400 });
      }

      // Jadwal yang sudah ada dibaca dulu, lalu hanya yang BELUM ada yang
      // ditambahkan. Ini wajib karena satu objek kini bisa punya beberapa
      // jadwal per bulan (frekuensi mingguan). Upsert biasa akan menimpa
      // baris mana pun yang kuncinya sama — termasuk jadwal yang sudah
      // SELESAI — sehingga riwayat pelaksanaan bisa hilang.
      const { data: sudahAda, error: bacaError } = await client
        .from('inspeksi_jadwal')
        .select('jenis,objek_id,tanggal_rencana')
        .eq('site', siteTarget)
        .eq('periode', periode);
      if (bacaError) throw bacaError;

      const kunci = (j: string, o: string, t: string) => `${j}|${o}|${t}`;
      const ada = new Set(
        (sudahAda ?? []).map(b => kunci(
          String(b.jenis),
          String(b.objek_id ?? ''),
          String(b.tanggal_rencana ?? '').slice(0, 10),
        )),
      );

      const baru = dibuat.filter(b => !ada.has(kunci(
        String(b.jenis),
        String(b.objek_id ?? ''),
        String(b.tanggal_rencana ?? '').slice(0, 10),
      )));

      if (baru.length > 0) {
        const { error } = await client.from('inspeksi_jadwal').insert(baru);
        if (error) throw error;
      }

      return NextResponse.json({
        success: true,
        dibuat: baru.length,
        dilewati: dibuat.length - baru.length,
        periode,
      });
    }

    if (aksi === 'selesai' || aksi === 'ajukan_persetujuan') {
      const id = body?.id;
      if (!id) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 });

      // Jika diajukan oleh PIC, status masuk ke 'menunggu_persetujuan' untuk divalidasi Manager/PJO.
      // Jika diselesaikan oleh Manager/Superuser, langsung 'selesai'.
      const targetStatus = aksi === 'ajukan_persetujuan' || caller.role === 'pic' ? 'menunggu_persetujuan' : 'selesai';

      const patch: Record<string, unknown> = {
        status: targetStatus,
        tanggal_selesai: String(body?.tanggal_selesai ?? '').slice(0, 10) || tanggalISO(new Date()),
        petugas: caller.userId ?? null,
        waktu_lapor: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      };
      if (body?.catatan != null) patch.catatan = String(body.catatan);

      let q = client.from('inspeksi_jadwal').update(patch).eq('id', id);
      if (picSite) q = q.eq('site', picSite);
      const { error } = await q;
      if (error) throw error;
      return NextResponse.json({
        success: true,
        status: targetStatus,
        pesan: targetStatus === 'menunggu_persetujuan'
          ? 'Inspeksi berhasil diajukan untuk approval Manager / PJO'
          : 'Inspeksi berhasil ditandai selesai',
      });
    }

    if (aksi === 'approve') {
      const id = body?.id;
      if (!id) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 });
      if (!['superuser', 'administrator', 'manager'].includes(String(caller.role))) {
        return NextResponse.json({ error: 'Hanya Pengawas/Manager/Superuser yang dapat menyetujui inspeksi' }, { status: 403 });
      }

      const patch: Record<string, unknown> = {
        status: 'selesai',
        waktu_verifikasi: new Date().toISOString(),
        diverifikasi_oleh: caller.userId ?? null,
        updated_at: new Date().toISOString(),
      };
      if (body?.catatan != null) patch.catatan = String(body.catatan);

      const { error } = await client.from('inspeksi_jadwal').update(patch).eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, pesan: 'Inspeksi berhasil disetujui' });
    }

    if (aksi === 'approve_all') {
      if (!['superuser', 'administrator', 'manager'].includes(String(caller.role))) {
        return NextResponse.json({ error: 'Hanya Pengawas/Manager/Superuser yang dapat menyetujui inspeksi' }, { status: 403 });
      }

      const bulkIds = Array.isArray(body?.ids) ? body.ids : null;
      const targetSite = body?.site ? String(body.site).trim() : null;

      const patch: Record<string, unknown> = {
        status: 'selesai',
        waktu_verifikasi: new Date().toISOString(),
        diverifikasi_oleh: caller.userId ?? null,
        updated_at: new Date().toISOString(),
      };

      let q = client.from('inspeksi_jadwal').update(patch).eq('status', 'menunggu_persetujuan');
      if (bulkIds && bulkIds.length > 0) {
        q = q.in('id', bulkIds);
      }
      if (targetSite) {
        q = q.eq('site', targetSite);
      }

      const { data: updatedData, error } = await q.select('id');
      if (error) throw error;
      const count = updatedData?.length ?? 0;
      return NextResponse.json({
        success: true,
        count,
        pesan: `${count} inspeksi berhasil disetujui sekaligus.`,
      });
    }

    if (aksi === 'reject') {
      const id = body?.id;
      if (!id) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 });
      if (!['superuser', 'administrator', 'manager'].includes(String(caller.role))) {
        return NextResponse.json({ error: 'Hanya Pengawas/Manager/Superuser yang dapat menolak inspeksi' }, { status: 403 });
      }
      const catatanAlasan = String(body?.catatan ?? '').trim();
      if (!catatanAlasan) {
        return NextResponse.json({ error: 'Alasan penolakan wajib diisi pada catatan' }, { status: 400 });
      }

      const patch: Record<string, unknown> = {
        status: 'ditolak',
        catatan: catatanAlasan,
        waktu_verifikasi: new Date().toISOString(),
        diverifikasi_oleh: caller.userId ?? null,
        updated_at: new Date().toISOString(),
      };

      const { error } = await client.from('inspeksi_jadwal').update(patch).eq('id', id);
      if (error) throw error;
      return NextResponse.json({ success: true, pesan: 'Inspeksi ditolak untuk dilakukan evaluasi ulang.' });
    }

    if (aksi === 'edit_approval') {
      // Superuser: koreksi data persetujuan pada inspeksi yang sudah diproses
      // (selesai/ditolak). Mengubah status, verifier, dan catatan verifikasi.
      if (String(caller.role) !== 'superuser') {
        return NextResponse.json({ error: 'Hanya Superuser yang dapat mengedit data persetujuan inspeksi' }, { status: 403 });
      }
      const idEdit = body?.id;
      if (!idEdit) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 });

      const patchEdit: Record<string, unknown> = { updated_at: new Date().toISOString() };
      if (body?.status != null) patchEdit.status = String(body.status);
      if (body?.diverifikasi_oleh !== undefined) patchEdit.diverifikasi_oleh = body.diverifikasi_oleh ? String(body.diverifikasi_oleh) : null;
      if (body?.catatan !== undefined) patchEdit.catatan = String(body.catatan);
      if (body?.waktu_verifikasi !== undefined) patchEdit.waktu_verifikasi = body.waktu_verifikasi ? String(body.waktu_verifikasi) : null;

      const { error } = await client.from('inspeksi_jadwal').update(patchEdit).eq('id', idEdit);
      if (error) throw error;
      return NextResponse.json({ success: true, pesan: 'Data persetujuan inspeksi diperbarui' });
    }

    if (aksi === 'delete') {
      // Superuser: hapus total satu baris jadwal inspeksi beserta persetujuannya.
      if (String(caller.role) !== 'superuser') {
        return NextResponse.json({ error: 'Hanya Superuser yang dapat menghapus data inspeksi' }, { status: 403 });
      }
      const idDel = body?.id;
      if (!idDel) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 });
      const { error } = await client.from('inspeksi_jadwal').delete().eq('id', idDel);
      if (error) throw error;
      return NextResponse.json({ success: true, pesan: 'Data inspeksi dihapus' });
    }

    if (aksi === 'batal') {
      const id = body?.id;
      if (!id) return NextResponse.json({ error: 'id wajib diisi' }, { status: 400 });
      let q = client.from('inspeksi_jadwal')
        .update({ status: 'dibatalkan', updated_at: new Date().toISOString() })
        .eq('id', id);
      if (picSite) q = q.eq('site', picSite);
      const { error } = await q;
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    if (aksi === 'tambah') {
      const jenis = String(body?.jenis ?? '').trim() as JenisInspeksi;
      if (!JENIS_META[jenis]) return NextResponse.json({ error: 'Jenis inspeksi tidak dikenal' }, { status: 400 });
      const site = picSite || String(body?.site ?? '').trim();
      const tanggal = String(body?.tanggal_rencana ?? '').slice(0, 10);
      if (!site || !tanggal) {
        return NextResponse.json({ error: 'Site dan tanggal rencana wajib diisi' }, { status: 400 });
      }
      const { error } = await client.from('inspeksi_jadwal').insert({
        jenis,
        site,
        objek_id: String(body?.objek_id ?? ''),
        objek_nama: String(body?.objek_nama ?? ''),
        periode: periodeBulan(tanggal),
        tanggal_rencana: tanggal,
        status: 'rencana',
        frekuensi_hari: Number(body?.frekuensi_hari) || FREKUENSI_HARI_BAWAAN[jenis],
        catatan: String(body?.catatan ?? '') || null,
      });
      if (error) throw error;
      return NextResponse.json({ success: true });
    }

    return NextResponse.json({ error: 'Aksi tidak dikenal' }, { status: 400 });
  } catch (err) {
    const pesan = err instanceof Error ? err.message : 'Gagal memproses jadwal inspeksi';
    if (/42P01|PGRST205|does not exist|schema cache/i.test(pesan)) {
      return NextResponse.json({ error: TABEL_SIAP_PESAN }, { status: 500 });
    }
    console.error('[inspeksi/jadwal]', err);
    return NextResponse.json({ error: pesan }, { status: 500 });
  }
}
