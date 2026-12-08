import { NextRequest, NextResponse } from 'next/server';

import { integrationAdminClient } from '@/lib/integration-settings';
import { checkUserLegalitas } from '@/lib/legalitas-guard';
import { getServerCaller, requireServerRole } from '@/lib/server-auth';
import {
  formatNomorSuratPengantar,
  isWaitingStatus,
  type SuratPengantarConfig,
} from '@/lib/surat-pengantar';
import { signSuratId } from '@/lib/surat-pengantar-sig';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const supabase = () => integrationAdminClient();
const ROLES_MEDIC = ['superuser', 'administrator'] as const;

export async function POST(req: NextRequest) {
  try {
    const caller = await getServerCaller(req);
    const denied = requireServerRole(caller, ROLES_MEDIC);
    if (denied) return denied;

    const legalitas = await checkUserLegalitas(caller!.userId, caller!.role, 'medis_klinis');
    if (!legalitas.allowed) {
      return NextResponse.json({ error: legalitas.message || 'Kewenangan legalitas tidak mencukupi' }, { status: 403 });
    }

    const db = supabase();
    const body = await req.json();
    const ids = Array.isArray(body.ids)
      ? body.ids.map((x: unknown) => String(x).trim()).filter(Boolean)
      : [];

    if (ids.length < 2) {
      return NextResponse.json(
        { error: 'Batch membutuhkan minimal 2 pengajuan' },
        { status: 400 },
      );
    }

    const { data: rows, error: fetchErr } = await db
      .from('surat_pengantar_mcu')
      .select('*')
      .in('id', ids);

    if (fetchErr) return NextResponse.json({ error: fetchErr.message }, { status: 500 });
    if (!rows || rows.length < 2) {
      return NextResponse.json({ error: 'Data pengajuan batch tidak ditemukan' }, { status: 404 });
    }

    for (const r of rows) {
      if (!isWaitingStatus(String(r.status))) {
        return NextResponse.json(
          { error: 'Semua pengajuan dalam batch harus berstatus menunggu persetujuan' },
          { status: 409 },
        );
      }
    }

    const first = rows[0];
    const site = String(first.site || '').trim();
    const faskes = String(first.faskes_tujuan || '').trim();
    const tglRencana = String(first.tanggal_rencana || '').slice(0, 10);

    const mismatch = rows.some(
      (r) =>
        String(r.site || '').trim() !== site ||
        String(r.faskes_tujuan || '').trim() !== faskes ||
        String(r.tanggal_rencana || '').slice(0, 10) !== tglRencana,
    );
    if (mismatch) {
      return NextResponse.json(
        { error: 'Semua peserta batch harus memiliki Site, Vendor/Faskes, dan Tanggal MCU yang sama' },
        { status: 400 },
      );
    }

    const [{ data: katRows }, { data: faskesRow }] = await Promise.all([
      db.from('master_kategori_mcu').select('kode, izinkan_batch'),
      first.faskes_id
        ? db
            .from('master_faskes_mcu')
            .select('pakai_template_paket_untuk_followup')
            .eq('id', first.faskes_id)
            .maybeSingle()
        : Promise.resolve({ data: null }),
    ]);

    const katMap = new Map<string, boolean>();
    for (const k of katRows ?? []) {
      katMap.set(String(k.kode), Boolean(k.izinkan_batch));
    }
    const bypassFu = Boolean(faskesRow?.pakai_template_paket_untuk_followup);
    const blockedKat = rows.find((r) => {
      const allowed = katMap.get(String(r.jenis_pengantar));
      return allowed === false && !bypassFu;
    });
    if (blockedKat) {
      return NextResponse.json(
        {
          error: `Kategori ${blockedKat.jenis_pengantar} pada vendor ini tidak diizinkan untuk penerbitan Batch`,
        },
        { status: 400 },
      );
    }

    const [profRes, cfgRes, maxSingleRes, maxBatchRes] = await Promise.all([
      db
        .from('user_profiles')
        .select('full_name, username')
        .eq('user_id', caller!.userId)
        .maybeSingle(),
      db.from('app_settings').select('value').eq('key', 'surat_pengantar_config').maybeSingle(),
      db
        .from('surat_pengantar_mcu')
        .select('nomor_urut')
        .eq('tahun_surat', new Date().getFullYear())
        .not('nomor_urut', 'is', null)
        .order('nomor_urut', { ascending: false })
        .limit(1)
        .maybeSingle(),
      db
        .from('surat_pengantar_batch')
        .select('nomor_urut')
        .eq('tahun_surat', new Date().getFullYear())
        .not('nomor_urut', 'is', null)
        .order('nomor_urut', { ascending: false })
        .limit(1)
        .maybeSingle(),
    ]);

    const actorName = String(profRes.data?.full_name || profRes.data?.username || caller!.role);
    const cfg = (cfgRes.data?.value ?? {}) as Partial<SuratPengantarConfig>;
    const now = new Date();
    const tahunSurat = now.getFullYear();
    const nextUrut =
      Math.max(
        Number(maxSingleRes.data?.nomor_urut) || 0,
        Number(maxBatchRes.data?.nomor_urut) || 0,
      ) + 1;
    const noSurat = formatNomorSuratPengantar(nextUrut, cfg, now);
    const nowIso = now.toISOString();

    const modePemeriksaan = body.mode_pemeriksaan === 'MANUAL' ? 'MANUAL' : 'PAKET';
    const paketPemeriksaan = Array.isArray(body.paket_pemeriksaan)
      ? body.paket_pemeriksaan.map((x: unknown) => String(x).trim()).filter(Boolean)
      : [];

    const { data: batchCreated, error: batchErr } = await db
      .from('surat_pengantar_batch')
      .insert({
        no_surat: noSurat,
        nomor_urut: nextUrut,
        tahun_surat: tahunSurat,
        site,
        faskes_id: first.faskes_id ?? null,
        faskes_tujuan: faskes,
        alamat_faskes: first.alamat_faskes ?? null,
        tanggal_rencana: tglRencana,
        mode_pemeriksaan: modePemeriksaan,
        paket_pemeriksaan: paketPemeriksaan,
        paragraf_pendukung: String(body.paragraf_pendukung || first.paragraf_pendukung || '').trim() || null,
        status: 'DISETUJUI',
        created_by: caller!.userId,
        created_by_name: actorName,
        qshe_by: caller!.userId,
        qshe_by_name: actorName,
        qshe_at: nowIso,
        qshe_catatan: String(body.catatan || '').trim() || null,
      })
      .select('*')
      .single();

    if (batchErr) return NextResponse.json({ error: batchErr.message }, { status: 500 });

    const { error: updErr } = await db
      .from('surat_pengantar_mcu')
      .update({
        batch_id: batchCreated.id,
        no_surat: noSurat,
        tahun_surat: tahunSurat,
        status: 'DISETUJUI',
        qshe_status: 'DISETUJUI',
        qshe_by: caller!.userId,
        qshe_by_name: actorName,
        qshe_at: nowIso,
        updated_at: nowIso,
      })
      .in('id', ids);

    if (updErr) return NextResponse.json({ error: updErr.message }, { status: 500 });

    await db.from('surat_pengantar_audit').insert({
      batch_id: batchCreated.id,
      action: 'BATCH_APPROVE',
      actor_user_id: caller!.userId,
      actor_name: actorName,
      actor_role: caller!.role,
      after_data: { no_surat: noSurat, member_ids: ids },
    });

    return NextResponse.json(
      {
        data: {
          ...batchCreated,
          verify_sig: signSuratId(String(batchCreated.id)),
        },
      },
      { status: 201 },
    );
  } catch (err) {
    console.error('POST /api/surat-pengantar/batch error:', err);
    return NextResponse.json({ error: 'Gagal menerbitkan Batch Surat Pengantar' }, { status: 500 });
  }
}
