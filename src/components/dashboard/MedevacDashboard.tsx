'use client';

import { useCallback, useEffect, useState } from 'react';
import { Ambulance, RefreshCw } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { useSiteLock } from '@/lib/auth-context';
import { useSites } from '@/lib/site-list';
import { MCUChart } from '@/components/dashboard/MCUDashboardShared';
import PageLoading from '@/components/ui/page-loading';

interface MedevacDashboardData {
  tabelSiap: boolean;
  catatan?: string;
  ringkasan: {
    totalLog: number;
    drillCount: number;
    nyataCount: number;
    tepatCount: number;
    terlambatCount: number;
    persenTepat: number;
    rataAktual: number | null;
    rujukanKlinikTotal: number;
    rujukanBelumLog: number;
    mouAktif: number;
    mouMendekati: number;
    mouKedaluwarsa: number;
  };
  perSiteResponse: { site: string; rataMenit: number; targetMenit: number }[];
  logs: {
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
  }[];
  rujukanKlinik: {
    id: string;
    tanggal: string;
    site: string;
    namaRs: string;
    sudahLog: boolean;
  }[];
}

export default function MedevacDashboard() {
  const { isLocked, lockedSite } = useSiteLock();
  const { sites } = useSites();
  const [site, setSite] = useState(isLocked ? lockedSite : '');
  const [tahun, setTahun] = useState(String(new Date().getFullYear()));
  const [data, setData] = useState<MedevacDashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isLocked && lockedSite) setSite(lockedSite);
  }, [isLocked, lockedSite]);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams();
      if (site) qs.set('site', site);
      if (tahun) qs.set('tahun', tahun);
      const r = await authFetch(`/api/medevac?${qs.toString()}`) as unknown as MedevacDashboardData;
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat dashboard MEDEVAC.');
    } finally {
      setLoading(false);
    }
  }, [site, tahun]);

  useEffect(() => { void load(); }, [load]);

  if (loading && !data) return <PageLoading label="Memuat Dashboard MEDEVAC" />;

  if (!data) {
    return (
      <div className="dashboard mcu-live-dashboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(220,38,38,0.08)', color: '#B91C1C', fontSize: 12 }}>
          {error || 'Data MEDEVAC tidak tersedia.'}
        </div>
      </div>
    );
  }

  if (!data.tabelSiap) {
    return (
      <div className="dashboard mcu-live-dashboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(217,119,6,0.10)', border: '1px solid rgba(217,119,6,0.4)', color: '#92400E', fontSize: 12 }}>
          {data.catatan || 'Tabel MEDEVAC belum tersedia di database.'}
        </div>
      </div>
    );
  }

  const r = data.ringkasan;
  const totalMou = r.mouAktif + r.mouMendekati + r.mouKedaluwarsa;
  const totalAktivitas = r.drillCount + r.nyataCount;

  return (
    <div className="dashboard mcu-live-dashboard" style={{ gap: 8 }}>
      {/* Top Bar */}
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
            <span>Tahun</span>
            <select
              value={tahun}
              onChange={(e) => setTahun(e.target.value)}
              style={{ height: 26, fontSize: 11, borderRadius: 6, border: '1px solid var(--border)', padding: '0 6px', background: 'var(--background)' }}
            >
              <option value="2025">2025</option>
              <option value="2026">2026</option>
              <option value="2027">2027</option>
            </select>
          </label>

          <label><span>Log MEDEVAC</span><b style={{ fontSize: 11 }}>{r.totalLog}</b></label>
          <label><span>Drill / Nyata</span><b style={{ fontSize: 11 }}>{r.drillCount} / {r.nyataCount}</b></label>
          <label><span>Rata Response</span><b style={{ fontSize: 11 }}>{r.rataAktual != null ? `${r.rataAktual} mnt` : '-'}</b></label>
          <label><span>Tepat Target</span><b style={{ fontSize: 11, color: r.persenTepat >= 85 ? '#00B894' : '#FF7A00' }}>{r.persenTepat}%</b></label>
          <label><span>RS MoU Aktif</span><b style={{ fontSize: 11, color: r.mouKedaluwarsa > 0 ? '#FF2D2D' : '#00B894' }}>{r.mouAktif} / {totalMou}</b></label>

          <button type="button" onClick={() => void load()} disabled={loading} className="mcu-dashboard-refresh">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        {error && <span style={{ fontSize: 10, color: '#B91C1C' }}>{error}</span>}
      </div>

      {/* Baris 1: 3 Card */}
      <div className="mcu-live-chart-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, flex: 1, minHeight: 0 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Kepatuhan Response Time</h2><p>Evakuasi &amp; drill memenuhi target waktu</p></div></div>
          <div className="mcu-dashboard-chart">
            {r.totalLog > 0 ? (
              <MCUChart
                type="doughnut"
                labels={['Tepat Target', 'Melebihi Target']}
                values={[r.tepatCount, r.terlambatCount]}
                colors={['#00B894', '#FF2D2D']}
                centerText={`${r.persenTepat}%`}
                percentLabels
              />
            ) : <Kosong label="Belum ada log response time" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Rata Response Time per Site (menit)</h2><p>Waktu aktual rata-rata dari titik jemput ke RS</p></div></div>
          <div className="mcu-dashboard-chart">
            {data.perSiteResponse.length > 0 ? (
              <MCUChart
                type="bar"
                labels={data.perSiteResponse.map((s) => s.site)}
                values={data.perSiteResponse.map((s) => s.rataMenit)}
                colors={data.perSiteResponse.map((s) => (s.rataMenit <= s.targetMenit ? '#00B894' : '#FF2D2D'))}
                horizontal
                legendLabel="Menit"
              />
            ) : <Kosong label="Belum ada data response time per site" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Aktivitas MEDEVAC</h2><p>Perbandingan Drill / Simulasi vs Evakuasi Darurat Nyata</p></div></div>
          <div className="mcu-dashboard-chart">
            {totalAktivitas > 0 ? (
              <MCUChart
                type="bar"
                labels={['Drill / Simulasi', 'Evakuasi Darurat Nyata']}
                values={[r.drillCount, r.nyataCount]}
                colors={['#3498DB', '#FF2D2D']}
                horizontal
                legendLabel="Jumlah"
              />
            ) : <Kosong label="Belum ada aktivitas evakuasi" />}
          </div>
        </div>
      </div>

      {/* Baris 2: 2 Card (Card 4 & Card 5) */}
      <div className="mcu-live-chart-row mcu-live-chart-row--two" style={{ flex: '1 1 0', minHeight: 170 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Status MoU RS Rujukan</h2><p>Kesiapan kerja sama faskes rujukan darurat</p></div></div>
          <div className="mcu-dashboard-chart">
            {totalMou > 0 ? (
              <MCUChart
                type="doughnut"
                labels={['MoU Aktif', 'H-60 Kedaluwarsa', 'Kedaluwarsa']}
                values={[r.mouAktif, r.mouMendekati, r.mouKedaluwarsa]}
                colors={['#00B894', '#FF7A00', '#FF2D2D']}
                centerText={String(totalMou)}
                percentLabels
              />
            ) : <Kosong label="Belum ada data RS rujukan MoU" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div className="card-head">
            <div>
              <h2>Log MEDEVAC Terbaru</h2>
              <p>Riwayat drill dan evakuasi gawat darurat medis</p>
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 2px' }}>
            {data.logs.length > 0 ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                <thead>
                  <tr style={{ textAlign: 'left', color: 'var(--muted-foreground)', borderBottom: '1px solid var(--border)' }}>
                    <th style={{ padding: '4px 6px' }}>Tanggal / Site</th>
                    <th style={{ padding: '4px 6px' }}>Jenis</th>
                    <th style={{ padding: '4px 6px' }}>Rute / RS Tujuan</th>
                    <th style={{ padding: '4px 6px', textAlign: 'right' }}>Response</th>
                  </tr>
                </thead>
                <tbody>
                  {data.logs.slice(0, 10).map((l) => (
                    <tr key={l.id} style={{ borderBottom: '1px solid var(--border)' }}>
                      <td style={{ padding: '5px 6px' }}>
                        <div style={{ fontWeight: 600 }}>{l.tanggal}</div>
                        <div style={{ fontSize: 10, color: 'var(--muted-foreground)' }}>{l.site}</div>
                      </td>
                      <td style={{ padding: '5px 6px', fontWeight: 600 }}>
                        {l.jenis === 'NYATA' ? 'Evakuasi Darurat' : 'Drill'}
                      </td>
                      <td style={{ padding: '5px 6px', color: 'var(--muted-foreground)' }}>
                        {l.lokasiJemput} → {l.rsTujuan}
                      </td>
                      <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 700, color: l.tepatTarget ? '#00B894' : '#FF2D2D' }}>
                        {l.aktualMenit} / {l.targetMenit} mnt
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            ) : <Kosong label="Belum ada log drill maupun evakuasi darurat" />}
          </div>
        </div>
      </div>
    </div>
  );
}

function Kosong({ label }: { label: string }) {
  return (
    <div role="status" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, color: 'var(--muted-foreground)', textAlign: 'center' }}>
      <Ambulance size={28} style={{ opacity: 0.35, color: 'var(--brand-primary, #ff4d00)' }} />
      <span style={{ fontSize: 11.5, fontWeight: 600 }}>{label}</span>
    </div>
  );
}
