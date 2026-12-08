'use client';

// Dashboard > Evaluasi Pengendalian: bukti efektivitas tindakan pengendalian
// sebelum-sesudah, bahan tinjauan manajemen (ISO 45001:2018 klausul 9.1.2
// dan 10.2). Angka berasal dari register evaluasi yang sudah dihitung
// sistemnya, bukan data karangan.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, RefreshCw } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { MCUChart } from '@/components/dashboard/MCUDashboardShared';
import PageLoading from '@/components/ui/page-loading';
import { PALET_BAR } from '@/lib/chart-standard';

interface PerSumber {
  sumber: string;
  label: string;
  total: number;
  efektif: number;
  tidakEfektif: number;
}

interface Ringkasan {
  total: number;
  efektif: number;
  tidakEfektif: number;
  belumDinilai: number;
  persenEfektif: number;
  perSumber: PerSumber[];
}

export default function EvaluasiPengendalianDashboard() {
  const [ringkasan, setRingkasan] = useState<Ringkasan | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const muat = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await authFetch('/api/pengendalian/evaluasi') as { ringkasan?: Ringkasan };
      setRingkasan(r.ringkasan ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal memuat evaluasi pengendalian.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { void muat(); }, [muat]);
  // perSumber dihitung server lewat ringkasEfektivitas dan label sumbernya
  // sudah diformat; ambil 8 teratas agar chart tidak ramai.
  const perSumber = useMemo(
    () => (ringkasan?.perSumber ?? []).slice(0, 8).map((p) => ({ ...p, tidak: p.tidakEfektif, label: p.label || p.sumber })),
    [ringkasan?.perSumber],
  );

  if (loading && !ringkasan) return <PageLoading label="Memuat evaluasi pengendalian" />;

  return (
    <div className="dashboard mcu-live-dashboard" style={{ gap: 8 }}>
      <div className="mcu-live-top-bar" style={{ flexShrink: 0 }}>
        <div className="mcu-dashboard-filters">
          <label><span>Total Evaluasi</span><b style={{ fontSize: 11 }}>{ringkasan?.total ?? 0}</b></label>
          <label><span>Efektif</span><b style={{ fontSize: 11, color: '#0F7B5F' }}>{ringkasan?.efektif ?? 0}</b></label>
          <label><span>Tidak Efektif</span><b style={{ fontSize: 11, color: (ringkasan?.tidakEfektif ?? 0) ? '#C02626' : '#0F7B5F' }}>{ringkasan?.tidakEfektif ?? 0}</b></label>
          <label><span>Belum Dinilai</span><b style={{ fontSize: 11, color: 'var(--muted-foreground)' }}>{ringkasan?.belumDinilai ?? 0}</b></label>
          <label><span>Kepatuhan Efektivitas</span><b style={{ fontSize: 11, color: (ringkasan?.persenEfektif ?? 0) >= 85 ? '#0F7B5F' : '#B45309' }}>{ringkasan?.persenEfektif ?? 0}%</b></label>
          <button type="button" onClick={() => void muat()} disabled={loading} className="mcu-dashboard-refresh">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} aria-hidden="true" /> Refresh
          </button>
        </div>
        {error && <span style={{ fontSize: 10, color: '#C02626' }}>{error}</span>}
      </div>
      <div className="mcu-live-chart-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, flex: 1, minHeight: 0 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Seberapa efektif pengendalian yang sudah dievaluasi?</h2><p>Status efektif vs tidak efektif dari register</p></div></div>
          <div className="mcu-dashboard-chart">
            {(ringkasan?.total ?? 0) > 0 ? (
              <MCUChart
                type="doughnut"
                labels={['Efektif', 'Tidak Efektif', 'Belum Dinilai']}
                values={[ringkasan?.efektif ?? 0, ringkasan?.tidakEfektif ?? 0, ringkasan?.belumDinilai ?? 0]}
                colors={['#0F7B5F', '#C02626', '#778899']}
                centerText={String(ringkasan?.total ?? 0)}
                percentLabels
              />
            ) : (
              <div role="status" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--muted-foreground)' }}>
                <Activity size={28} style={{ opacity: 0.35, color: 'var(--brand-primary, #ff4d00)' }} aria-hidden="true" />
                <p style={{ fontSize: 11.5, margin: 0 }}>Belum ada evaluasi pengendalian. Isi lewat menu Administrator, pilih Evaluasi Pengendalian.</p>
              </div>
            )}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Sumber pengendalian mana yang paling banyak dievaluasi?</h2><p>Sebaran evaluasi per sumber</p></div></div>
          <div className="mcu-dashboard-chart">
            {perSumber.length > 0 ? (
              <MCUChart
                type="bar"
                labels={perSumber.map((p) => p.label)}
                values={perSumber.map((p) => p.total)}
                colors={PALET_BAR}
                horizontal
                legendLabel="Total evaluasi"
              />
            ) : (
              <div role="status" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--muted-foreground)' }}>
                <p style={{ fontSize: 11.5, margin: 0 }}>Belum ada data sumber pengendalian.</p>
              </div>
            )}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Sumber mana yang pengendaliannya kurang efektif?</h2><p>Evaluasi tidak efektif per sumber</p></div></div>
          <div className="mcu-dashboard-chart">
            {perSumber.some((p) => p.tidak > 0) ? (
              <MCUChart
                type="bar"
                labels={perSumber.filter((p) => p.tidak > 0).map((p) => p.label)}
                values={perSumber.filter((p) => p.tidak > 0).map((p) => p.tidak)}
                colors={perSumber.filter((p) => p.tidak > 0).map(() => '#C02626')}
                horizontal
                legendLabel="Evaluasi tidak efektif"
              />
            ) : (
              <div role="status" style={{ flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, color: 'var(--muted-foreground)' }}>
                <p style={{ fontSize: 11.5, margin: 0 }}>Tidak ada evaluasi tidak efektif.</p>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}