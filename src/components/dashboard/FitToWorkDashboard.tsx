'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, ShieldCheck } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { useSiteLock } from '@/lib/auth-context';
import { useSites } from '@/lib/site-list';
import { MCUChart } from '@/components/dashboard/MCUDashboardShared';
import PageLoading from '@/components/ui/page-loading';

interface FtwDashboardData {
  tabelSiap: boolean;
  catatan?: string;
  ringkasan: {
    total: number;
    fit: number;
    monitoring: number;
    unfit: number;
    persenFit: number;
    rataTidur: number | null;
    rataKss: number | null;
    rataPvtMs: number | null;
  };
  perShift: { shift: string; fit: number; monitoring: number; unfit: number }[];
  perRisiko: { risiko: string; perhatian: number; total: number }[];
  perDepartemen: { departemen: string; persenFit: number; total: number }[];
  sebaranKss: { label: string; jumlah: number }[];
  perhatian: {
    id: string;
    nama: string;
    nik: string;
    site: string;
    department: string;
    tglFtw: string;
    shift: string;
    risiko: string;
    tidur24j: number;
    kssSkor: number;
    pvtMeanMs: number | null;
    status: string;
    alasan: string[];
  }[];
}

export default function FitToWorkDashboard() {
  const { isLocked, lockedSite } = useSiteLock();
  const { sites } = useSites();
  const [site, setSite] = useState(isLocked ? lockedSite : '');
  const [tanggal, setTanggal] = useState(() => new Date().toISOString().slice(0, 10));
  const [data, setData] = useState<FtwDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isLocked && lockedSite) setSite(lockedSite);
  }, [isLocked, lockedSite]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({ dashboard: '1' });
      if (site) qs.set('site', site);
      if (tanggal) qs.set('tanggal', tanggal);
      const r = await authFetch(`/api/ftw?${qs.toString()}`) as unknown as FtwDashboardData;
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat dashboard Fit-to-Work');
    } finally {
      setLoading(false);
    }
  }, [site, tanggal]);

  useEffect(() => { void load(); }, [load]);

  if (loading && !data) return <PageLoading label="Memuat Dashboard Fit-to-Work" />;

  if (!data) {
    return (
      <div className="dashboard mcu-live-dashboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(220,38,38,0.08)', color: '#B91C1C', fontSize: 12 }}>
          {error || 'Data Fit-to-Work tidak tersedia.'}
        </div>
      </div>
    );
  }

  if (!data.tabelSiap) {
    return (
      <div className="dashboard mcu-live-dashboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(217,119,6,0.10)', border: '1px solid rgba(217,119,6,0.4)', color: '#92400E', fontSize: 12 }}>
          {data.catatan || 'Tabel Fit-to-Work belum tersedia di database.'}
        </div>
      </div>
    );
  }

  const r = data.ringkasan;
  const adaData = r.total > 0;

  return (
    <div className="dashboard mcu-live-dashboard" style={{ gap: 8 }}>
      {/* Top Bar: Filter & Ringkasan Teknis */}
      <div className="mcu-live-top-bar" style={{ flexShrink: 0 }}>
        <div className="mcu-dashboard-filters">
          <label>
            <span>Site</span>
            <select
              value={site}
              disabled={isLocked}
              onChange={(e) => setSite(e.target.value)}
              style={{ height: 26, fontSize: 11, borderRadius: 6, border: '1px solid var(--border)', padding: '0 6px', background: 'var(--background)' }}
            >
              {!isLocked && <option value="">Semua Site</option>}
              {sites.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
          <label>
            <span>Tanggal</span>
            <input
              type="date"
              value={tanggal}
              onChange={(e) => setTanggal(e.target.value)}
              style={{ height: 26, fontSize: 11, borderRadius: 6, border: '1px solid var(--border)', padding: '0 6px', background: 'var(--background)' }}
            />
          </label>

          <label><span>Total Cek</span><b style={{ fontSize: 11 }}>{r.total}</b></label>
          <label><span>Fit To Work</span><b style={{ fontSize: 11, color: '#00B894' }}>{r.fit}</b></label>
          <label><span>Fit With Note</span><b style={{ fontSize: 11, color: r.monitoring ? '#FF7A00' : '#00B894' }}>{r.monitoring}</b></label>
          <label><span>Currently Unfit</span><b style={{ fontSize: 11, color: r.unfit ? '#FF2D2D' : '#00B894' }}>{r.unfit}</b></label>
          <label><span>Kesiapan</span><b style={{ fontSize: 11, color: r.persenFit >= 90 ? '#00B894' : '#FF7A00' }}>{r.persenFit}%</b></label>
          <label><span>Rata Tidur</span><b style={{ fontSize: 11 }}>{r.rataTidur != null ? `${r.rataTidur}j` : '-'}</b></label>
          <label><span>Rata PVT</span><b style={{ fontSize: 11 }}>{r.rataPvtMs != null ? `${r.rataPvtMs} ms` : '-'}</b></label>

          <button type="button" onClick={() => void load()} disabled={loading} className="mcu-dashboard-refresh">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        {error && <span style={{ fontSize: 10, color: '#B91C1C' }}>{error}</span>}
      </div>

      {/* Baris 1: 3 Grafik */}
      <div className="mcu-live-chart-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, flex: 1, minHeight: 0 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Status Kesiapan Kerja</h2><p>Distribusi Fit To Work, Fit With Note &amp; Currently Unfit</p></div></div>
          <div className="mcu-dashboard-chart">
            {adaData ? (
              <MCUChart
                type="doughnut"
                labels={['Fit To Work', 'Fit With Note', 'Currently Unfit']}
                values={[r.fit, r.monitoring, r.unfit]}
                colors={['#00B894', '#FF7A00', '#FF2D2D']}
                centerText={String(r.total)}
                percentLabels
              />
            ) : <Kosong label="Belum ada data Fit-to-Work" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Temuan Fatigue per Risiko Kerja</h2><p>Jumlah Fit With Note &amp; Currently Unfit per jenis tugas</p></div></div>
          <div className="mcu-dashboard-chart">
            {data.perRisiko.length > 0 ? (
              <MCUChart
                type="bar"
                labels={data.perRisiko.map((x) => x.risiko)}
                values={data.perRisiko.map((x) => x.perhatian)}
                colors={data.perRisiko.map((x) => (x.perhatian > 0 ? '#FF7A00' : '#00B894'))}
                horizontal
                legendLabel="Fit With Note / Currently Unfit"
              />
            ) : <Kosong label="Belum ada data risiko kerja" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Sebaran Skor Kantuk (KSS)</h2><p>Karolinska Sleepiness Scale: Segar (1–5) · Waspada (6–7) · Berat (8–9)</p></div></div>
          <div className="mcu-dashboard-chart">
            {adaData ? (
              <MCUChart
                type="bar"
                labels={data.sebaranKss.map((k) => k.label)}
                values={data.sebaranKss.map((k) => k.jumlah)}
                colors={['#00B894', '#FF7A00', '#FF2D2D']}
                horizontal
                legendLabel="Jumlah Pekerja"
              />
            ) : <Kosong label="Belum ada data KSS" />}
          </div>
        </div>
      </div>

      {/* Baris 2: Kesiapan per Departemen & Tabel Perhatian */}
      <div className="mcu-live-chart-row mcu-live-chart-row--two" style={{ flex: '1 1 0', minHeight: 170 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Tingkat Kesiapan per Departemen (%)</h2><p>Persentase pekerja berstatus Fit To Work di tiap departemen</p></div></div>
          <div className="mcu-dashboard-chart">
            {data.perDepartemen.length > 0 ? (
              <MCUChart
                type="bar"
                labels={data.perDepartemen.map((d) => d.departemen)}
                values={data.perDepartemen.map((d) => d.persenFit)}
                colors={data.perDepartemen.map((d) => (d.persenFit >= 90 ? '#00B894' : d.persenFit >= 75 ? '#FF7A00' : '#FF2D2D'))}
                horizontal
                legendLabel="% Fit To Work"
              />
            ) : <Kosong label="Belum ada data departemen" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div className="card-head">
            <div>
              <h2>Daftar Perhatian (Currently Unfit &amp; Fit With Note)</h2>
              <p>Pekerja yang memerlukan tindak lanjut sebelum/selama shift</p>
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 2px' }}>
            {data.perhatian.length > 0 ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--muted-foreground)', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '4px 6px' }}>Pekerja / Site</th>
                    <th style={{ padding: '4px 6px' }}>Shift / Risiko</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right' }}>Tidur / KSS</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {data.perhatian.map((p) => {
                    const isUnfit = p.status === 'UNFIT';
                    const warna = isUnfit ? '#DC2626' : '#D97706';
                    return (
                      <tr key={p.id} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '5px 6px' }}>
                          <div style={{ fontWeight: 600 }}>{p.nama}</div>
                          <div style={{ fontSize: 10, color: 'var(--muted-foreground)' }}>{p.site} · {p.tglFtw}</div>
                        </td>
                        <td style={{ padding: '5px 6px', color: 'var(--muted-foreground)' }}>
                          <div>Shift {p.shift}</div>
                          <div style={{ fontSize: 10 }}>{p.risiko}</div>
                        </td>
                        <td style={{ padding: '5px 6px', textAlign: 'right' }}>
                          <div>{p.tidur24j}j · KSS {p.kssSkor}/9</div>
                          {p.pvtMeanMs != null && <div style={{ fontSize: 10, color: 'var(--muted-foreground)' }}>PVT {p.pvtMeanMs} ms</div>}
                        </td>
                        <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 700, color: warna }}>
                          {isUnfit ? 'Currently Unfit' : 'Fit With Note'}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : <Kosong label="Semua pekerja dalam status Fit To Work" />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Kosong({ label }: { label: string }) {
  return (
    <div role="status" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, color: 'var(--muted-foreground)', textAlign: 'center' }}>
      <ShieldCheck size={28} style={{ opacity: 0.35, color: 'var(--brand-primary, #ff4d00)' }} />
      <span style={{ fontSize: 11.5, fontWeight: 600 }}>{label}</span>
    </div>
  );
}
