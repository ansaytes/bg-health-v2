'use client';

import { useCallback, useEffect, useState } from 'react';
import { AlertTriangle, Ambulance, CheckCircle2, Plus, RefreshCw, ShieldAlert, Trash2 } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { useSiteLock } from '@/lib/auth-context';
import { useSites } from '@/lib/site-list';

interface RsRujukan {
  id: string;
  site: string;
  namaRs: string;
  tingkatFaskes: string;
  jarakKm: number | null;
  estimasiMenit: number | null;
  kontakDarurat: string | null;
  mouBerlakuSd: string;
  status: 'aktif' | 'mendekati' | 'kedaluwarsa';
  sisaHari: number;
}

interface LogMedevac {
  id: string;
  site: string;
  tanggal: string;
  jenis: 'DRILL' | 'NYATA';
  lokasiJemput: string;
  rsTujuan: string;
  armadaAmbulans: string | null;
  targetMenit: number;
  aktualMenit: number;
  tepatTarget: boolean;
  kendala: string | null;
}

interface RujukanKlinik {
  id: string;
  tanggal: string;
  site: string;
  namaRs: string;
  sudahLog: boolean;
}

export default function MedevacAdminTab({ onBukaPica }: { onBukaPica?: () => void }) {
  const { isLocked, lockedSite } = useSiteLock();
  const { sites } = useSites();

  const [tabelSiap, setTabelSiap] = useState(true);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [subTab, setSubTab] = useState<'log' | 'rs'>('log');

  const [rsList, setRsList] = useState<RsRujukan[]>([]);
  const [logs, setLogs] = useState<LogMedevac[]>([]);
  const [rujukanKlinik, setRujukanKlinik] = useState<RujukanKlinik[]>([]);

  // Form Log MEDEVAC
  const [site, setSite] = useState(isLocked ? lockedSite : 'Head Office');
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [jenis, setJenis] = useState<'DRILL' | 'NYATA'>('DRILL');
  const [lokasiJemput, setLokasiJemput] = useState('');
  const [rsTujuan, setRsTujuan] = useState('');
  const [armada, setArmada] = useState('');
  const [targetMenit, setTargetMenit] = useState('15');
  const [aktualMenit, setAktualMenit] = useState('');
  const [kunjunganId, setKunjunganId] = useState<string | null>(null);
  const [kendala, setKendala] = useState('');

  // Form RS Rujukan
  const [namaRs, setNamaRs] = useState('');
  const [tingkatFaskes, setTingkatFaskes] = useState('RS Tipe C / IGD 24 Jam');
  const [jarakKm, setJarakKm] = useState('');
  const [estimasiMenit, setEstimasiMenit] = useState('');
  const [kontakDarurat, setKontakDarurat] = useState('');
  const [mouBerlakuSd, setMouBerlakuSd] = useState('');

  useEffect(() => {
    if (isLocked && lockedSite) setSite(lockedSite);
  }, [isLocked, lockedSite]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await authFetch('/api/medevac') as unknown as {
        tabelSiap: boolean;
        rsList?: RsRujukan[];
        logs?: LogMedevac[];
        rujukanKlinik?: RujukanKlinik[];
      };
      setTabelSiap(r.tabelSiap !== false);
      setRsList(r.rsList ?? []);
      setLogs(r.logs ?? []);
      setRujukanKlinik(r.rujukanKlinik ?? []);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data MEDEVAC.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void load(); }, [load]);

  async function simpanLog(e: React.FormEvent) {
    e.preventDefault();
    if (!lokasiJemput.trim() || !rsTujuan.trim() || !aktualMenit) {
      setError('Lokasi jemput, RS tujuan, dan response time aktual wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await authFetch('/api/medevac', {
        method: 'POST',
        body: JSON.stringify({
          tipe: 'log',
          site,
          tanggal,
          jenis,
          lokasiJemput: lokasiJemput.trim(),
          rsTujuan: rsTujuan.trim(),
          armadaAmbulans: armada.trim(),
          targetMenit: Number(targetMenit) || 15,
          aktualMenit: Number(aktualMenit),
          kunjunganId,
          kendala: kendala.trim(),
        }),
      });
      setLokasiJemput('');
      setRsTujuan('');
      setArmada('');
      setAktualMenit('');
      setKunjunganId(null);
      setKendala('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan log MEDEVAC.');
    } finally {
      setSaving(false);
    }
  }

  async function simpanRs(e: React.FormEvent) {
    e.preventDefault();
    if (!namaRs.trim() || !mouBerlakuSd) {
      setError('Nama RS dan tanggal berlaku MoU wajib diisi.');
      return;
    }
    setSaving(true);
    setError('');
    try {
      await authFetch('/api/medevac', {
        method: 'POST',
        body: JSON.stringify({
          tipe: 'rs',
          site,
          namaRs: namaRs.trim(),
          tingkatFaskes,
          jarakKm,
          estimasiMenit,
          kontakDarurat: kontakDarurat.trim(),
          mouBerlakuSd,
        }),
      });
      setNamaRs('');
      setJarakKm('');
      setEstimasiMenit('');
      setKontakDarurat('');
      setMouBerlakuSd('');
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyimpan RS rujukan.');
    } finally {
      setSaving(false);
    }
  }

  async function hapusItem(id: string, tipe: 'log' | 'rs') {
    try {
      await authFetch(`/api/medevac?id=${encodeURIComponent(id)}&tipe=${tipe}`, { method: 'DELETE' });
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghapus data.');
    }
  }

  const belumLog = rujukanKlinik.filter((r) => !r.sudahLog);

  return (
    <div className="admin-scroll-body" style={{ flex: 1, minHeight: 0, overflow: 'auto', padding: '12px 16px 24px' }}>
      <div style={{ width: '100%', display: 'flex', flexDirection: 'column', gap: 12 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
          <div>
            <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0 }}>MEDEVAC &amp; Rumah Sakit Rujukan</h2>
            <p style={{ fontSize: 11.5, color: 'var(--muted-foreground)', margin: 0 }}>
              Terhubung dengan rujukan RS Kunjungan Berobat, armada Ambulans, dan Register PICA.
            </p>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            <button type="button" onClick={() => setSubTab('log')} style={{ height: 30, padding: '0 12px', borderRadius: 6, border: '1px solid var(--border)', background: subTab === 'log' ? '#ff4d00' : 'var(--card)', color: subTab === 'log' ? '#fff' : 'var(--foreground)', fontSize: 12, fontWeight: 600 }}>
              Log Drill &amp; Evakuasi ({logs.length})
            </button>
            <button type="button" onClick={() => setSubTab('rs')} style={{ height: 30, padding: '0 12px', borderRadius: 6, border: '1px solid var(--border)', background: subTab === 'rs' ? '#ff4d00' : 'var(--card)', color: subTab === 'rs' ? '#fff' : 'var(--foreground)', fontSize: 12, fontWeight: 600 }}>
              RS Rujukan MoU ({rsList.length})
            </button>
            <button type="button" onClick={() => void load()} disabled={loading} style={{ height: 30, padding: '0 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--card)', fontSize: 12 }}>
              <RefreshCw size={13} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>

        {!tabelSiap && (
          <div style={{ padding: '10px 12px', borderRadius: 8, background: 'rgba(217,119,6,0.1)', border: '1px solid rgba(217,119,6,0.35)', color: '#92400E', fontSize: 12 }}>
            Tabel <code>medevac_rujukan_rs</code> dan <code>medevac_log</code> belum tersedia di database.
          </div>
        )}
        {error && <div style={{ padding: '8px 12px', borderRadius: 8, background: 'rgba(220,38,38,0.08)', color: '#B91C1C', fontSize: 12 }}>{error}</div>}

        {/* Pintasan opsional dari Kunjungan Berobat Rujuk RS (hanya jika gawat darurat) */}
        {subTab === 'log' && belumLog.length > 0 && (
          <details style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, padding: '8px 12px' }}>
            <summary style={{ fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: 6 }}>
              <Ambulance size={14} color="#ff4d00" />
              Pintasan: Ambil dari Rujukan RS Kunjungan Berobat ({belumLog.length}) — hanya jika bersifat gawat darurat / MEDEVAC
            </summary>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 8 }}>
              {belumLog.slice(0, 8).map((rk) => (
                <button
                  key={rk.id}
                  type="button"
                  onClick={() => {
                    if (!isLocked && rk.site !== '-') setSite(rk.site);
                    setTanggal(rk.tanggal);
                    setJenis('NYATA');
                    setLokasiJemput('Klinik Site');
                    setRsTujuan(rk.namaRs);
                    setKunjunganId(rk.id);
                  }}
                  style={{ padding: '4px 10px', borderRadius: 6, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 11, fontWeight: 600 }}
                >
                  {rk.tanggal} · {rk.site} → {rk.namaRs}
                </button>
              ))}
            </div>
          </details>
        )}

        {subTab === 'log' ? (
          <>
            <form onSubmit={simpanLog} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
                <select value={site} disabled={isLocked} onChange={(e) => setSite(e.target.value)} style={{ height: 34, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }}>
                  {sites.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <input type="date" value={tanggal} onChange={(e) => setTanggal(e.target.value)} style={{ height: 34, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <select value={jenis} onChange={(e) => setJenis(e.target.value as 'DRILL' | 'NYATA')} style={{ height: 34, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }}>
                  <option value="DRILL">Drill / Simulasi MEDEVAC</option>
                  <option value="NYATA">Evakuasi Medis Nyata</option>
                </select>
                <input type="text" placeholder="Lokasi Jemput (Pit/Workshop/Klinik) *" value={lokasiJemput} onChange={(e) => setLokasiJemput(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="text" list="medevac-rs-list" placeholder="RS Tujuan *" value={rsTujuan} onChange={(e) => setRsTujuan(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <datalist id="medevac-rs-list">
                  {rsList.map((r) => <option key={r.id} value={r.namaRs} />)}
                </datalist>
                <input type="text" placeholder="Unit Ambulans (mis. AMB-01)" value={armada} onChange={(e) => setArmada(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="number" min={1} placeholder="Target (menit)" value={targetMenit} onChange={(e) => setTargetMenit(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="number" min={1} placeholder="Aktual (menit) *" value={aktualMenit} onChange={(e) => setAktualMenit(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
              </div>
              <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                <input type="text" placeholder="Kendala / catatan evaluasi (opsional)..." value={kendala} onChange={(e) => setKendala(e.target.value)} style={{ flex: 1, height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <button type="submit" disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 8, border: 'none', background: '#ff4d00', color: '#fff', fontSize: 12, fontWeight: 600 }}>
                  <Plus size={14} /> {saving ? 'Menyimpan...' : 'Simpan Log'}
                </button>
              </div>
            </form>

            <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                    <th style={{ padding: '8px 10px' }}>Tanggal / Site</th>
                    <th style={{ padding: '8px 10px' }}>Jenis</th>
                    <th style={{ padding: '8px 10px' }}>Rute &amp; Armada</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Response Time</th>
                    <th style={{ padding: '8px 10px' }}>Status</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {logs.length === 0 ? (
                    <tr><td colSpan={6} style={{ padding: 18, textAlign: 'center', color: 'var(--muted-foreground)' }}>Belum ada log MEDEVAC.</td></tr>
                  ) : logs.map((l) => (
                    <tr key={l.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '8px 10px' }}><div style={{ fontWeight: 600 }}>{l.tanggal}</div><div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>{l.site}</div></td>
                      <td style={{ padding: '8px 10px', fontWeight: 600 }}>{l.jenis === 'NYATA' ? 'Evakuasi Nyata' : 'Drill'}</td>
                      <td style={{ padding: '8px 10px' }}><div>{l.lokasiJemput} → {l.rsTujuan}</div>{l.armadaAmbulans && <div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>Unit: {l.armadaAmbulans}</div>}</td>
                      <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: 700, color: l.tepatTarget ? '#0F7B5F' : '#B91C1C' }}>{l.aktualMenit} / {l.targetMenit} mnt</td>
                      <td style={{ padding: '8px 10px' }}>
                        {l.tepatTarget ? (
                          <span style={{ color: '#0F7B5F', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><CheckCircle2 size={13} /> Tepat Target</span>
                        ) : (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
                            <span style={{ color: '#B91C1C', fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}><AlertTriangle size={13} /> Terlambat</span>
                            {onBukaPica && (
                              <button type="button" onClick={onBukaPica} style={{ fontSize: 10.5, padding: '2px 6px', borderRadius: 4, border: '1px solid var(--border)', background: 'var(--background)' }}>Buka PICA</button>
                            )}
                          </span>
                        )}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                        <button type="button" onClick={() => void hapusItem(l.id, 'log')} style={{ border: 'none', background: 'transparent', color: '#B91C1C', padding: 4 }}><Trash2 size={14} /></button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        ) : (
          <>
            <form onSubmit={simpanRs} style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, padding: 14, display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: 8 }}>
                <select value={site} disabled={isLocked} onChange={(e) => setSite(e.target.value)} style={{ height: 34, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }}>
                  {sites.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
                <input type="text" placeholder="Nama RS Rujukan *" value={namaRs} onChange={(e) => setNamaRs(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="text" placeholder="Tingkat / Fasilitas (IGD/ICU)" value={tingkatFaskes} onChange={(e) => setTingkatFaskes(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="number" step="0.1" placeholder="Jarak (km)" value={jarakKm} onChange={(e) => setJarakKm(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="number" placeholder="Estimasi Tempuh (menit)" value={estimasiMenit} onChange={(e) => setEstimasiMenit(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <input type="text" placeholder="Kontak Darurat IGD" value={kontakDarurat} onChange={(e) => setKontakDarurat(e.target.value)} style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }} />
                <label style={{ display: 'flex', flexDirection: 'column', gap: 2, fontSize: 10.5, color: 'var(--muted-foreground)' }}>
                  MoU Berlaku Sampai *
                  <input type="date" value={mouBerlakuSd} onChange={(e) => setMouBerlakuSd(e.target.value)} style={{ height: 34, padding: '0 8px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12, color: 'var(--foreground)' }} />
                </label>
              </div>
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="submit" disabled={saving} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 8, border: 'none', background: '#ff4d00', color: '#fff', fontSize: 12, fontWeight: 600 }}>
                  <Plus size={14} /> {saving ? 'Menyimpan...' : 'Simpan RS Rujukan'}
                </button>
              </div>
            </form>

            <div style={{ background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 10, overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                <thead>
                  <tr style={{ textAlign: 'left', borderBottom: '1px solid var(--border)', color: 'var(--muted-foreground)' }}>
                    <th style={{ padding: '8px 10px' }}>RS Rujukan / Site</th>
                    <th style={{ padding: '8px 10px' }}>Jarak &amp; Tempuh</th>
                    <th style={{ padding: '8px 10px' }}>Kontak IGD</th>
                    <th style={{ padding: '8px 10px' }}>MoU Berlaku</th>
                    <th style={{ padding: '8px 10px' }}>Status</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Aksi</th>
                  </tr>
                </thead>
                <tbody>
                  {rsList.length === 0 ? (
                    <tr><td colSpan={6} style={{ padding: 18, textAlign: 'center', color: 'var(--muted-foreground)' }}>Belum ada data RS rujukan MoU.</td></tr>
                  ) : rsList.map((r) => {
                    const warna = r.status === 'kedaluwarsa' ? '#B91C1C' : r.status === 'mendekati' ? '#B45309' : '#0F7B5F';
                    const Icon = r.status === 'kedaluwarsa' ? ShieldAlert : r.status === 'mendekati' ? AlertTriangle : CheckCircle2;
                    return (
                      <tr key={r.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '8px 10px' }}><div style={{ fontWeight: 600 }}>{r.namaRs}</div><div style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>{r.site} · {r.tingkatFaskes}</div></td>
                        <td style={{ padding: '8px 10px' }}>{r.jarakKm != null ? `${r.jarakKm} km` : '-'}{r.estimasiMenit != null ? ` (${r.estimasiMenit} mnt)` : ''}</td>
                        <td style={{ padding: '8px 10px' }}>{r.kontakDarurat || '-'}</td>
                        <td style={{ padding: '8px 10px' }}>{r.mouBerlakuSd}</td>
                        <td style={{ padding: '8px 10px' }}>
                          <span style={{ color: warna, fontWeight: 700, display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                            <Icon size={13} /> {r.status === 'kedaluwarsa' ? 'Kedaluwarsa' : r.status === 'mendekati' ? `H-${r.sisaHari}` : 'Aktif'}
                          </span>
                        </td>
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>
                          <button type="button" onClick={() => void hapusItem(r.id, 'rs')} style={{ border: 'none', background: 'transparent', color: '#B91C1C', padding: 4 }}><Trash2 size={14} /></button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
