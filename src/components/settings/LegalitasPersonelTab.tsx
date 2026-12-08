'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { useSiteLock } from '@/lib/auth-context';
import { useSites } from '@/lib/site-list';

interface LegalitasRow {
  id: string;
  userId?: string | null;
  nama: string;
  peran: string;
  site: string;
  jenisSertifikat: string;
  nomorDokumen: string;
  penerbit: string | null;
  tanggalTerbit: string | null;
  tanggalBerlaku: string;
  status: 'aktif' | 'mendekati' | 'kedaluwarsa';
  sisaHari: number;
}

const PERAN_OPTIONS = [
  'Dokter Perusahaan',
  'Paramedik',
  'Ahli K3 / Higiene Industri',
  'Petugas Pengukur Lingkungan Kerja',
  'Petugas P3K',
];

const SERTIFIKAT_OPTIONS = [
  'STR (Surat Tanda Registrasi)',
  'SIP (Surat Izin Praktik)',
  'Sertifikat Hiperkes',
  'Ahli K3 Lingkungan Kerja',
  'Petugas Pengukur Higiene Industri',
  'Sertifikat P3K',
  'Lainnya',
];

export default function LegalitasPersonelTab() {
  const { isLocked, lockedSite } = useSiteLock();
  const { sites } = useSites();
  const [rows, setRows] = useState<LegalitasRow[]>([]);
  const [ringkasan, setRingkasan] = useState({ total: 0, aktif: 0, mendekati: 0, kedaluwarsa: 0 });
  const [tabelSiap, setTabelSiap] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const [nama, setNama] = useState('');
  const [peran, setPeran] = useState(PERAN_OPTIONS[0]);
  const [site, setSite] = useState(isLocked ? lockedSite : 'Head Office');
  const [jenisSertifikat, setJenisSertifikat] = useState(SERTIFIKAT_OPTIONS[0]);
  const [nomorDokumen, setNomorDokumen] = useState('');
  const [penerbit, setPenerbit] = useState('');
  const [tanggalTerbit, setTanggalTerbit] = useState('');
  const [tanggalBerlaku, setTanggalBerlaku] = useState('');
  const [userId, setUserId] = useState('');
  const [userOptions, setUserOptions] = useState<Array<{ userId: string; label: string }>>([]);

  useEffect(() => {
    if (isLocked && lockedSite) setSite(lockedSite);
  }, [isLocked, lockedSite]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await authFetch('/api/legalitas-personel') as unknown as {
        tabelSiap: boolean;
        data: LegalitasRow[];
        users?: Array<{ userId: string; label: string }>;
        ringkasan: typeof ringkasan;
      };
      setTabelSiap(r.tabelSiap !== false);
      setRows(r.data ?? []);
      setUserOptions(r.users ?? []);
      if (r.ringkasan) setRingkasan(r.ringkasan);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data legalitas personel.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function handleTambah(e: React.FormEvent) {
    e.preventDefault();
    if (!nama.trim() || !nomorDokumen.trim() || !tanggalBerlaku) {
      setError('Nama, nomor dokumen, dan tanggal berlaku wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await authFetch('/api/legalitas-personel', {
        method: 'POST',
        body: JSON.stringify({
          userId: userId || null,
          nama: nama.trim(),
          peran,
          site,
          jenisSertifikat,
          nomorDokumen: nomorDokumen.trim(),
          penerbit: penerbit.trim(),
          tanggalTerbit,
          tanggalBerlaku,
        }),
      });
      setUserId('');
      setNama('');
      setNomorDokumen('');
      setPenerbit('');
      setTanggalTerbit('');
      setTanggalBerlaku('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan data.');
    } finally {
      setSaving(false);
    }
  }

  async function handleHapus(id: string) {
    try {
      await authFetch(`/api/legalitas-personel?id=${encodeURIComponent(id)}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  }

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
      {/* Ringkasan */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <span style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', fontSize: 12 }}>
            Total Dokumen: <b>{ringkasan.total}</b>
          </span>
          <span style={{ padding: '4px 10px', borderRadius: 6, background: 'rgba(15,123,95,0.1)', color: '#0F7B5F', fontSize: 12, fontWeight: 600 }}>
            Aktif: {ringkasan.aktif}
          </span>
          <span style={{ padding: '4px 10px', borderRadius: 6, background: 'rgba(217,119,6,0.1)', color: '#B45309', fontSize: 12, fontWeight: 600 }}>
            H-60 Kedaluwarsa: {ringkasan.mendekati}
          </span>
          <span style={{ padding: '4px 10px', borderRadius: 6, background: 'rgba(220,38,38,0.1)', color: '#B91C1C', fontSize: 12, fontWeight: 600 }}>
            Kedaluwarsa: {ringkasan.kedaluwarsa}
          </span>
        </div>
        <button type="button" onClick={() => void load()} disabled={loading} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 32, padding: '0 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 12 }}>
          <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
        </button>
      </div>

      {!tabelSiap && (
        <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', color: '#92400E', fontSize: 12 }}>
          Tabel <code>personel_legalitas</code> belum tersedia di database. Jalankan skema SQL terbaru terlebih dahulu.
        </div>
      )}

      {error && (
        <div style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(220,38,38,0.08)', color: '#B91C1C', fontSize: 12 }}>
          {error}
        </div>
      )}

      {/* Form Tambah */}
      <form
        onSubmit={handleTambah}
        className="space-y-3 rounded-xl border border-border bg-card p-4"
      >
        <h3 className="m-0 text-sm font-bold text-foreground">
          Tambah Legalitas / Sertifikat Personel
        </h3>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Tautkan Akun Login (Opsional)
            </label>
            <select
              value={userId}
              onChange={(e) => setUserId(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            >
              <option value="">Pilih Akun Login (Opsional)</option>
              {userOptions.map((u) => (
                <option key={u.userId} value={u.userId}>
                  {u.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Nama Personel *
            </label>
            <input
              type="text"
              placeholder="Nama lengkap personel"
              value={nama}
              onChange={(e) => setNama(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Peran / Profesi *
            </label>
            <select
              value={peran}
              onChange={(e) => setPeran(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            >
              {PERAN_OPTIONS.map((p) => (
                <option key={p} value={p}>
                  {p}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Jobsite *
            </label>
            <select
              value={site}
              disabled={isLocked}
              onChange={(e) => setSite(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground disabled:opacity-60"
            >
              {sites.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Jenis Sertifikat *
            </label>
            <select
              value={jenisSertifikat}
              onChange={(e) => setJenisSertifikat(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            >
              {SERTIFIKAT_OPTIONS.map((j) => (
                <option key={j} value={j}>
                  {j}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Nomor STR / SIP / Sertifikat *
            </label>
            <input
              type="text"
              placeholder="Nomor dokumen legalitas"
              value={nomorDokumen}
              onChange={(e) => setNomorDokumen(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Instansi Penerbit
            </label>
            <input
              type="text"
              placeholder="Kemenkes / Kemnaker / IDI"
              value={penerbit}
              onChange={(e) => setPenerbit(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Tanggal Terbit
            </label>
            <input
              type="date"
              value={tanggalTerbit}
              onChange={(e) => setTanggalTerbit(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            />
          </div>

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Berlaku Sampai *
            </label>
            <input
              type="date"
              value={tanggalBerlaku}
              onChange={(e) => setTanggalBerlaku(e.target.value)}
              className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
            />
          </div>
        </div>
        <div className="flex justify-end pt-1">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-lg bg-[#ff4d00] px-4 text-xs font-semibold text-white hover:opacity-90 disabled:opacity-60"
          >
            <Plus size={14} aria-hidden="true" />
            {saving ? 'Menyimpan...' : 'Simpan Dokumen'}
          </button>
        </div>
      </form>

      {/* Tabel */}
      <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto' }}>
        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
          <thead>
            <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
              <th style={{ padding: '8px 10px' }}>Personel</th>
              <th style={{ padding: '8px 10px' }}>Site</th>
              <th style={{ padding: '8px 10px' }}>Jenis &amp; Nomor</th>
              <th style={{ padding: '8px 10px' }}>Berlaku Sampai</th>
              <th style={{ padding: '8px 10px' }}>Status</th>
              <th style={{ padding: '8px 10px', textAlign: 'right' }}>Aksi</th>
            </tr>
          </thead>
          <tbody>
            {rows.length === 0 ? (
              <tr>
                <td colSpan={6} style={{ padding: 20, textAlign: 'center', color: 'var(--muted-foreground)' }}>
                  Belum ada data legalitas personel.
                </td>
              </tr>
            ) : rows.map((r) => {
              const isExp = r.status === 'kedaluwarsa';
              const isWarn = r.status === 'mendekati';
              const warna = isExp ? '#B91C1C' : isWarn ? '#B45309' : '#0F7B5F';
              const Icon = isExp ? ShieldAlert : isWarn ? AlertTriangle : CheckCircle2;
              const label = isExp ? `Kedaluwarsa (${Math.abs(r.sisaHari)} hr)` : isWarn ? `H-${r.sisaHari}` : 'Aktif';
              return (
                <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                  <td style={{ padding: '8px 10px' }}>
                    <div style={{ fontWeight: 600 }}>{r.nama}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>{r.peran}</div>
                  </td>
                  <td style={{ padding: '8px 10px' }}>{r.site}</td>
                  <td style={{ padding: '8px 10px' }}>
                    <div style={{ fontWeight: 600 }}>{r.jenisSertifikat}</div>
                    <div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>No: {r.nomorDokumen}{r.penerbit ? ` · ${r.penerbit}` : ''}</div>
                  </td>
                  <td style={{ padding: '8px 10px' }}>{r.tanggalBerlaku}</td>
                  <td style={{ padding: '8px 10px' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4, fontWeight: 700, color: warna }}>
                      <Icon size={13} aria-hidden="true" /> {label}
                    </span>
                  </td>
                  <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                    <button type="button" onClick={() => void handleHapus(r.id)} title="Nonaktifkan" style={{ border: 'none', background: 'transparent', color: '#B91C1C', padding: 4 }}>
                      <Trash2 size={14} />
                    </button>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </div>
  );
}
