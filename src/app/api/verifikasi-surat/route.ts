import { NextRequest, NextResponse } from 'next/server';

import { decrypt } from '@/lib/encryption';
import { integrationAdminClient } from '@/lib/integration-settings';
import { maskNamaForPublic, verifySuratSig } from '@/lib/surat-pengantar-sig';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/**
 * GET /api/verifikasi-surat?id=<uuid>&sig=<hmac24>
 *
 * Endpoint verifikasi publik (read-only) untuk QR Code pada Surat Pengantar
 * tunggal maupun Batch.
 */
export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const id = searchParams.get('id') || '';
    const sig = searchParams.get('sig') || '';

    if (!verifySuratSig(id, sig)) {
      return NextResponse.json(
        { valid: false, error: 'Tanda tangan digital tidak valid atau URL verifikasi rusak.' },
        { status: 403 },
      );
    }

    const cleanId = id.trim().toLowerCase();
    const client = integrationAdminClient();

    const { data, error } = await client
      .from('surat_pengantar_mcu')
      .select(
        'id, no_surat, jenis_pengantar, is_calon_karyawan, nama_enc, site, faskes_tujuan, tanggal_rencana, status, hc_by_name, hc_at, qshe_by_name, qshe_at',
      )
      .eq('id', cleanId)
      .maybeSingle();

    if (error) {
      return NextResponse.json({ valid: false, error: 'Gagal memverifikasi dokumen.' }, { status: 500 });
    }

    if (data && data.status === 'DISETUJUI') {
      const { data: katRow } = await client
        .from('master_kategori_mcu')
        .select('nama_label')
        .eq('kode', String(data.jenis_pengantar))
        .maybeSingle();
      const rawNama = (data.nama_enc ? decrypt(data.nama_enc) : '') || '';

      return NextResponse.json({
        valid: true,
        document: {
          no_surat: data.no_surat,
          jenis_label: katRow?.nama_label || data.jenis_pengantar,
          is_calon_karyawan: Boolean(data.is_calon_karyawan),
          nama_masked: maskNamaForPublic(rawNama),
          site: data.site,
          faskes_tujuan: data.faskes_tujuan,
          tanggal_rencana: String(data.tanggal_rencana || '').slice(0, 10),
          hc_by_name: data.hc_by_name,
          hc_at: data.hc_at,
          qshe_by_name: data.qshe_by_name,
          qshe_at: data.qshe_at,
          sig_digest: sig.slice(0, 8).toUpperCase(),
        },
      });
    }

    // Cek apakah ID merujuk pada Surat Pengantar Batch
    const { data: batchData } = await client
      .from('surat_pengantar_batch')
      .select('id, no_surat, site, faskes_tujuan, tanggal_rencana, status, qshe_by_name, qshe_at')
      .eq('id', cleanId)
      .maybeSingle();

    if (batchData && batchData.status === 'DISETUJUI') {
      const { count } = await client
        .from('surat_pengantar_mcu')
        .select('id', { count: 'exact', head: true })
        .eq('batch_id', cleanId);

      return NextResponse.json({
        valid: true,
        document: {
          no_surat: batchData.no_surat,
          jenis_label: `Surat Pengantar Batch (${count ?? 0} Peserta)`,
          is_calon_karyawan: false,
          nama_masked: `Site ${batchData.site} (${count ?? 0} Peserta)`,
          site: batchData.site,
          faskes_tujuan: batchData.faskes_tujuan,
          tanggal_rencana: String(batchData.tanggal_rencana || '').slice(0, 10),
          hc_by_name: null,
          hc_at: null,
          qshe_by_name: batchData.qshe_by_name,
          qshe_at: batchData.qshe_at,
          sig_digest: sig.slice(0, 8).toUpperCase(),
        },
      });
    }

    return NextResponse.json(
      { valid: false, error: 'Dokumen tidak ditemukan atau belum disetujui resmi.' },
      { status: 404 },
    );
  } catch (err) {
    console.error('GET /api/verifikasi-surat error:', err);
    return NextResponse.json({ valid: false, error: 'Terjadi kesalahan server.' }, { status: 500 });
  }
}
