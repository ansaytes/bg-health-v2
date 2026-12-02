'use client';
// Data Entry > Approval Survey Ergonomi. Untuk role Manager (QSHE Manager / PJO) dan superuser.
// Nama & jabatan penyetuju diisi otomatis dari data employee akun yang login.
//
// Tampilan sengaja dibuat kartu-ringkas agar tidak kaku: ringkasan di atas,
// tab status di tengah, lalu daftar kartu survei yang bisa dibuka satu per satu.
import { useCallback, useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ClipboardCheck, CheckCircle2 } from 'lucide-react';
import { authFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { KLAS_COLOR, type Klasifikasi } from '@/lib/hc-ergo';
import { interpretasiFor } from '@/lib/ergo-wizard';
import { Chip, Btn, BtnRow, Notice, fmtDate } from '@/components/administrator/hc-ergo-ui';
import CenteredTabs from '@/components/ui/centered-tabs';
import { usePopup, Popup } from '@/lib/popup';

type Row = Record<string, any>;
type TabKey = 'MENUNGGU_PERSETUJUAN' | 'DISETUJUI' | 'DITOLAK_ULANG';
const TABS: { key: TabKey; label: string }[] = [
  { key: 'MENUNGGU_PERSETUJUAN', label: 'Menunggu Persetujuan' },
  { key: 'DISETUJUI', label: 'Sudah Disetujui' },
  { key: 'DITOLAK_ULANG', label: 'Ditolak / Ulang' },
];

const STATUS_TONE: Record<TabKey, { border: string; text: string; bg: string }> = {
  MENUNGGU_PERSETUJUAN: { bg: 'rgba(255, 77, 0, 0.08)', border: 'rgba(255, 77, 0, 0.35)', text: '#FF4D00' },
  DISETUJUI: { bg: 'rgba(0, 184, 148, 0.10)', border: 'rgba(0, 184, 148, 0.35)', text: '#00795f' },
  DITOLAK_ULANG: { bg: 'rgba(255, 45, 45, 0.08)', border: 'rgba(255, 45, 45, 0.35)', text: '#b3261e' },
};

export default function ErgoApproval() {
  const { profile, role } = useAuth();
  const [tab, setTab] = useState<TabKey>('MENUNGGU_PERSETUJUAN');
  const [rows, setRows] = useState<Row[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [catatan, setCatatan] = useState('');
  const [msg, setMsg] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState<string | null>(null);
  const canApprove = role === 'manager' || role === 'superuser';
  const isSuperuser = role === 'superuser';
  const { popup, popupState, closePopup } = usePopup();

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const r = await authFetch(`/api/ergo?resource=survey&status=${tab}`);
      setRows(r.data || []); setMsg(null);
    } catch (e) { setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Gagal memuat' }); }
    finally { setLoading(false); }
  }, [tab]);
  useEffect(() => { const id = setTimeout(load, 0); return () => clearTimeout(id); }, [load]);

  const [approvingAll, setApprovingAll] = useState(false);

  const act = async (s: Row, action: 'approve' | 'reject') => {
    if (action === 'reject' && !catatan.trim()) { setMsg({ kind: 'err', text: 'Isi alasan penolakan pada kolom catatan.' }); return; }
    setBusy(s.id);
    try {
      const r = await authFetch('/api/ergo', { method: 'PATCH', body: JSON.stringify({ resource: 'survey', id: s.id, action, catatan }) });
      setMsg({ kind: 'ok', text: action === 'approve' ? `Disetujui oleh ${r.data.disetujui_oleh}${r.data.disetujui_jabatan ? ` : ${r.data.disetujui_jabatan}` : ''}.` : 'Survei ditolak dan dikembalikan untuk diulang.' });
      setCatatan(''); setOpen(null); await load();
    } catch (e) { setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Gagal' }); }
    finally { setBusy(null); }
  };

  const actApproveAll = async () => {
    const validRows = rows.filter((r) => r.status === 'MENUNGGU_PERSETUJUAN' && r.sah);
    if (!validRows.length) {
      setMsg({ kind: 'err', text: 'Tidak ada survei yang memenuhi syarat untuk disetujui sekaligus.' });
      return;
    }
    setApprovingAll(true);
    try {
      const bulkIds = validRows.map((r) => r.id);
      const r = await authFetch<{ success: boolean; data?: { count: number; message: string } }>('/api/ergo', {
        method: 'PATCH',
        body: JSON.stringify({ resource: 'survey', action: 'approve_all', bulk_ids: bulkIds }),
      });
      setMsg({ kind: 'ok', text: r.data?.message || `${validRows.length} survei disetujui.` });
      await load();
    } catch (e) {
      setMsg({ kind: 'err', text: e instanceof Error ? e.message : 'Gagal menyetujui semua' });
    } finally {
      setApprovingAll(false);
    }
  };

  // ── Superuser: hapus & koreksi data persetujuan ──────────────────────
  const actDelete = (s: Row) => {
    popup({
      type: 'confirm',
      title: 'Hapus survei?',
      message: `Hapus survei "${s.metode} : ${s.aktivitas}" (${s.site}) beserta rekomendasi PICA-nya? Tindakan ini tidak dapat dibatalkan.`,
      confirmLabel: 'Hapus',
      onOk: async () => {
        try {
          await authFetch(`/api/ergo?resource=survey&id=${s.id}`, { method: 'DELETE' });
          await load();
          popup({ type: 'success', title: 'Berhasil', message: 'Survei berhasil dihapus.' });
        } catch (e) {
          popup({ type: 'error', title: 'Gagal menghapus', message: e instanceof Error ? e.message : 'Coba lagi.' });
        }
      },
    });
  };

  const actEditApproval = (s: Row) => {
    popup({
      type: 'prompt',
      title: 'Koreksi Catatan Persetujuan',
      message: 'Perbaiki catatan / koreksi persetujuan survei ini:',
      defaultValue: s.catatan_persetujuan || '',
      placeholder: 'Contoh: Disetujui ulang setelah verifikasi lapangan',
      onPromptOk: async (val) => {
        try {
          await authFetch('/api/ergo', {
            method: 'PATCH',
            body: JSON.stringify({ resource: 'survey', id: s.id, action: 'edit_approval', catatan_persetujuan: val.trim() }),
          });
          await load();
          popup({ type: 'success', title: 'Berhasil', message: 'Data persetujuan diperbarui.' });
        } catch (e) {
          popup({ type: 'error', title: 'Gagal memperbarui', message: e instanceof Error ? e.message : 'Coba lagi.' });
        }
      },
    });
  };

  const waitCount = useMemo(() => rows.filter((r) => r.status === 'MENUNGGU_PERSETUJUAN').length, [rows]);
  const validCount = useMemo(() => rows.filter((r) => r.sah).length, [rows]);
  const approvedCount = useMemo(() => rows.filter((r) => r.status === 'DISETUJUI').length, [rows]);
  const rejectedCount = useMemo(() => rows.filter((r) => r.status === 'DITOLAK_ULANG').length, [rows]);

  const tabsWithCount = useMemo(() => [
    { key: 'MENUNGGU_PERSETUJUAN' as const, label: 'Menunggu Persetujuan', count: waitCount },
    { key: 'DISETUJUI' as const, label: 'Sudah Disetujui', count: approvedCount },
    { key: 'DITOLAK_ULANG' as const, label: 'Ditolak / Ulang', count: rejectedCount },
  ], [waitCount, approvedCount, rejectedCount]);

  return (
    <div style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '12px 16px 16px', display: 'flex', flexDirection: 'column', gap: 10 }}>
      {/* ── Header dalam card, rata kiri ── */}
      <div
        className="card"
        style={{
          display: 'flex',
          alignItems: 'flex-start',
          justifyContent: 'flex-start',
          gap: 12,
          flexWrap: 'wrap',
          width: '100%',
          padding: '12px 16px',
          borderRadius: 10,
        }}
      >
        <div style={{ minWidth: 0, textAlign: 'left' }}>
          <h1 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--foreground)', textAlign: 'left', letterSpacing: '-0.01em' }}>
            Approval Survey Ergonomi
          </h1>
          <p style={{ fontSize: 11, color: 'var(--muted-foreground)', margin: '2px 0 0', lineHeight: 1.3, textAlign: 'left' }}>
            Hasil survei RULA, ROSA, dan WERA disetujui QSHE Manager / PJO
          </p>
          {canApprove && (
            <p style={{ fontSize: 11, color: 'var(--muted-foreground)', margin: '2px 0 0', lineHeight: 1.3, textAlign: 'left' }}>
              Disetujui Oleh : <b>{profile?.full_name || profile?.username}</b>
            </p>
          )}
        </div>

        {tab === 'MENUNGGU_PERSETUJUAN' && canApprove && validCount > 0 && (
          <Btn
            kind="primary"
            size="sm"
            disabled={approvingAll || loading}
            onClick={actApproveAll}
            style={{ fontWeight: 700, padding: '6px 14px', borderRadius: 8, fontSize: 11.5, display: 'inline-flex', alignItems: 'center', gap: 5 }}
          >
            <CheckCircle2 size={13} />
            {approvingAll ? 'Menyetujui...' : `Setujui Semua yang Sah (${validCount})`}
          </Btn>
        )}
      </div>

      {/* ── Tab Status ─────────────────────────── */}
      <div>
        <CenteredTabs
          tabs={tabsWithCount}
          active={tab}
          onChange={(key) => { setTab(key); setOpen(null); }}
          ariaLabel="Status Approval Survey Ergonomi"
          compact
        />
      </div>

      <AnimatePresence>
        {msg && (
          <motion.div key={msg.text} initial={{ opacity: 0, y: -6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: -6 }}>
            <Notice kind={msg.kind}>{msg.text}</Notice>
          </motion.div>
        )}
      </AnimatePresence>

      {rows.map((s, index) => {
        const isOpen = open === s.id;
        const tone = STATUS_TONE[s.status as TabKey] || STATUS_TONE[tab];
        const rk: Row[] = Array.isArray(s.hasil?.ringkasan) ? s.hasil.ringkasan : [];
        return (
          <motion.div
            key={s.id}
            initial={{ opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: Math.min(index * 0.03, 0.2), duration: 0.22 }}
            className="card"
            style={{ padding: '12px 14px', gap: 10, borderLeft: `3px solid ${tone.text}` }}
          >
            <div style={{ display: 'flex', gap: 12, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'space-between' }}>
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 800, fontSize: 14 }}>{s.metode} : {s.aktivitas}</div>
                <div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>{s.site} · {s.area_kerja} · {s.departemen} · {fmtDate(s.tanggal)}</div>
                <div style={{ fontSize: 11 }}>Pekerja: <b>{s.pekerja_diamati}</b> · Pengukur: {s.personil_pengukur} ({s.kualifikasi_pengukur})</div>
              </div>
              <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
                <div style={{ textAlign: 'center' }}><div style={{ fontSize: 9, color: 'var(--muted-foreground)' }}>SKOR</div><div style={{ fontSize: 24, fontWeight: 800, lineHeight: 1 }}>{s.skor_akhir}</div></div>
                <Chip text={String(s.klasifikasi).replace('_', ' ')} color={KLAS_COLOR[s.klasifikasi as Klasifikasi]} />
                <Btn onClick={() => setOpen(isOpen ? null : s.id)}>{isOpen ? 'Tutup' : 'Periksa'}</Btn>
                {isSuperuser && s.status !== 'MENUNGGU_PERSETUJUAN' && (
                  <Btn onClick={() => actEditApproval(s)} title="Koreksi data persetujuan">Edit</Btn>
                )}
                {isSuperuser && (
                  <Btn kind="danger" onClick={() => actDelete(s)} title="Hapus survei ini">Hapus</Btn>
                )}
              </div>
            </div>
            {s.status === 'DISETUJUI' && <div style={{ fontSize: 11 }}>Disetujui oleh <b>{s.disetujui_oleh}</b>{s.disetujui_jabatan ? ` : ${s.disetujui_jabatan}` : ''} pada {fmtDate(s.tgl_disetujui)}{s.catatan_persetujuan ? ` · Catatan: ${s.catatan_persetujuan}` : ''}</div>}
            {s.status === 'DITOLAK_ULANG' && s.catatan_persetujuan && <div style={{ fontSize: 11, color: '#E63946' }}>{s.catatan_persetujuan}</div>}
            {isOpen && (
              <div style={{ borderTop: '1px solid var(--border)', paddingTop: 10 }}>
                <div style={{ fontSize: 12, marginBottom: 6 }}><b>Interpretasi:</b> {interpretasiFor(s.metode, s.skor_akhir)}{s.perlu_pica ? ' : wajib PICA.' : ''}{s.batas_tindak_hari_kerja ? ` Batas tindak lanjut ${s.batas_tindak_hari_kerja} hari kerja.` : ''}</div>
                <div style={{ fontSize: 11, marginBottom: 6 }}>Keabsahan: {s.sah ? 'semua syarat terpenuhi' : <b style={{ color: '#E63946' }}>ada syarat yang belum terpenuhi</b>}{s.foto_url && <> · <a href={s.foto_url} target="_blank" rel="noreferrer" style={{ color: '#ff4d00' }}>Foto / dokumentasi</a></>}</div>
                {rk.length > 0 && (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11.5, marginBottom: 10 }}>
                    <tbody>{rk.map((r) => (
                      <tr key={r.judul}><td style={{ padding: '3px 6px', borderBottom: '1px solid var(--border)', whiteSpace: 'nowrap', verticalAlign: 'top' }}>{r.judul}</td>
                        <td style={{ padding: '3px 6px', borderBottom: '1px solid var(--border)' }}>{r.pilihan}{Array.isArray(r.tambahan) && r.tambahan.length > 0 && <div style={{ color: 'var(--muted-foreground)' }}>+ {r.tambahan.join('; ')}</div>}</td>
                        <td style={{ padding: '3px 6px', borderBottom: '1px solid var(--border)', fontWeight: 700 }}>{r.nilai}</td></tr>))}</tbody>
                  </table>
                )}
                {s.status === 'MENUNGGU_PERSETUJUAN' && canApprove && (
                  <div style={{ display: 'grid', gap: 8 }}>
                    <input value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Catatan persetujuan (wajib diisi bila menolak)"
                      style={{ height: 36, borderRadius: 7, border: '1px solid var(--border)', background: 'var(--background)', padding: '0 12px', fontSize: 12, color: 'var(--foreground)' }} />
                    <BtnRow>
                      <Btn kind="primary" size="md" disabled={!s.sah || busy === s.id} onClick={() => act(s, 'approve')} title={s.sah ? '' : 'Hasil tidak sah, tidak dapat disetujui'}>{busy === s.id ? 'Memproses…' : 'Setujui'}</Btn>
                      <Btn kind="danger" size="md" disabled={busy === s.id} onClick={() => act(s, 'reject')}>Tolak / Minta Ulang</Btn>
                    </BtnRow>
                  </div>
                )}
              </div>
            )}
          </motion.div>
        );
      })}
      {!rows.length && <div style={{ fontSize: 12, color: 'var(--muted-foreground)', padding: '16px 0' }}>{loading ? 'Memuat…' : 'Tidak ada survei pada status ini.'}</div>}
      <Popup state={popupState} closePopup={closePopup} />
    </div>
  );
}
