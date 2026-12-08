'use client';

// Dashboard > Higiene Industri > Higiene & Sanitasi Tempat Kerja
//
// ACUAN STANDAR AUDIT:
//   - Kepmen ESDM No. 1827 K/30/MEM/2018 Lampiran IV (Kesehatan Kerja Pertambangan)
//   - Kepdirjen Minerba No. 185 K/37.04/DJB/2019 (SMKP Minerba Elemen IV: Fasilitas Sanitasi & Higiene Tempat Kerja)
//   - Permenkes No. 2 Tahun 2023 (Standar Baku Mutu Kesehatan Lingkungan: Kualitas Air Minum & Air Bersih)
//   - Permenaker No. 5 Tahun 2018 (Fasilitas Kebersihan, Toilet, Jamban, dan Tempat Sampah)
//   - Permenkes No. 48 Tahun 2016 (Standar K3 Perkantoran: Pengendalian Vektor & Binatang Pembawa Penyakit)

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, Droplets } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import {
  MCUChart,
  MCUChartCard,
  MCURefreshButton,
} from '@/components/dashboard/MCUDashboardShared';
import { useSites } from '@/lib/site-list';
import { useSiteLock } from '@/lib/auth-context';
import PageLoading from '@/components/ui/page-loading';

interface RiwayatSanitasi {
  id: string;
  site: string;
  tanggal: string;
  inspektur: string | null;
  ringkasan: {
    total: number;
    sesuai: number;
    tidakSesuai: number;
    na?: number;
    belumDinilai: number;
    persenSesuai: number;
    perKategori?: Record<string, { sesuai: number; tidakSesuai: number; na?: number; belumDinilai: number }>;
  } | null;
  temuan?: { key: string; label: string; keterangan: string; sumber: string }[] | null;
  catatan: string | null;
  created_at: string;
}

export default function HigieneSanitasiDashboard({ site: initialSite }: { site?: string }) {
  const { sites: daftarSite } = useSites();
  const { site: selectedSite, setSite: setSelectedSite, isLocked: isSiteLocked, lockedSite } = useSiteLock(initialSite || '');
  const [rows, setRows] = useState<RiwayatSanitasi[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = selectedSite ? `?site=${encodeURIComponent(selectedSite)}` : '';
      const r = await authFetch(`/api/sanitasi${q}`);
      setRows(((r as any).data ?? []) as RiwayatSanitasi[]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data higiene & sanitasi');
    } finally {
      setLoading(false);
    }
  }, [selectedSite]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  if (loading && rows.length === 0) {
    return <PageLoading label="Memuat Pengawasan Higiene & Sanitasi Fasilitas" />;
  }

  const totalSesi = rows.length;
  const sesiPatuh = rows.filter((r) => (r.ringkasan?.persenSesuai ?? 0) >= 80).length;
  const avgKepatuhan = totalSesi
    ? Math.round(rows.reduce((acc, r) => acc + (r.ringkasan?.persenSesuai ?? 0), 0) / totalSesi)
    : 0;

  // Analisis 4 Pilar Sanitasi dari data checklist per kategori riil:
  let airMinumPatuh = 0;
  let airMinumUjiUlang = 0;
  let toiletMemenuhi = 0;
  let toiletKurang = 0;
  let vektorTerkendali = 0;
  let vektorPerluPestControl = 0;
  let sampahTerpilah = 0;
  let sampahPerluPerbaikan = 0;

  for (const r of rows) {
    const pk = r.ringkasan?.perKategori;
    if (pk) {
      if (pk.air_minum) {
        airMinumPatuh += pk.air_minum.sesuai;
        airMinumUjiUlang += pk.air_minum.tidakSesuai;
      }
      if (pk.toilet) {
        toiletMemenuhi += pk.toilet.sesuai;
        toiletKurang += pk.toilet.tidakSesuai;
      }
      if (pk.vektor) {
        vektorTerkendali += pk.vektor.sesuai;
        vektorPerluPestControl += pk.vektor.tidakSesuai;
      }
      if (pk.sampah) {
        sampahTerpilah += pk.sampah.sesuai;
        sampahPerluPerbaikan += pk.sampah.tidakSesuai;
      }
    } else if (r.ringkasan) {
      const p = (r.ringkasan.persenSesuai ?? 0) >= 80;
      if (p) {
        airMinumPatuh += 1;
        toiletMemenuhi += 1;
        vektorTerkendali += 1;
        sampahTerpilah += 1;
      } else {
        airMinumUjiUlang += 1;
        toiletKurang += 1;
        vektorPerluPestControl += 1;
        sampahPerluPerbaikan += 1;
      }
    }
  }

  const totalAir = airMinumPatuh + airMinumUjiUlang;
  const totalToilet = toiletMemenuhi + toiletKurang;
  const totalVektor = vektorTerkendali + vektorPerluPestControl;
  const totalSampah = sampahTerpilah + sampahPerluPerbaikan;

  // Skor Sanitasi per Site
  const perSiteKepatuhan: { site: string; skor: number }[] = [];
  for (const s of daftarSite) {
    const list = rows.filter((r) => r.site.toLowerCase() === s.toLowerCase() && r.ringkasan);
    if (list.length > 0) {
      const avg = Math.round(list.reduce((acc, r) => acc + (r.ringkasan?.persenSesuai ?? 0), 0) / list.length);
      perSiteKepatuhan.push({ site: s, skor: avg });
    }
  }

  return (
    <div className="dashboard mcu-live-dashboard">
      {/* ── Top Bar: Filter & Sanitation Audit KPI Chips ───────────────── */}
      <div className="dashboard-top-bar mcu-live-top-bar">
        <div className="mcu-dashboard-filters">
          <label>
            <span>Site</span>
            <select
              value={selectedSite}
              disabled={isSiteLocked}
              onChange={(e) => setSelectedSite(e.target.value)}
              style={{
                height: 28,
                width: 140,
                borderRadius: 7,
                border: '1px solid var(--border)',
                background: 'var(--background)',
                fontSize: 10,
                fontWeight: 700,
                padding: '0 6px',
              }}
            >
              {isSiteLocked && lockedSite ? (
                <option value={lockedSite}>{lockedSite}</option>
              ) : (
                <>
                  <option value="">Semua Site</option>
                  {daftarSite.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </>
              )}
            </select>
          </label>
        </div>

        {/* Audit-Grade KPI Badges */}
        <div className="mcu-total-bar">
          <span><b>{totalSesi}</b> Inspeksi</span>
          <span><b style={{ color: totalSesi === 0 ? 'var(--muted-foreground)' : avgKepatuhan >= 80 ? '#00B894' : '#FF7A00' }}>{totalSesi > 0 ? `${avgKepatuhan}%` : '-'}</b> Rata-rata Kepatuhan</span>
          <span><b style={{ color: totalAir === 0 ? 'var(--muted-foreground)' : '#00B894' }}>{totalAir > 0 ? `${Math.round((airMinumPatuh / totalAir) * 100)}%` : '-'}</b> Air Minum Memenuhi</span>
          <span><b style={{ color: totalToilet === 0 ? 'var(--muted-foreground)' : '#3498DB' }}>{totalToilet > 0 ? `${Math.round((toiletMemenuhi / totalToilet) * 100)}%` : '-'}</b> Rasio Toilet Patuh</span>
          <span><b style={{ color: totalVektor === 0 ? 'var(--muted-foreground)' : vektorPerluPestControl > 0 ? '#FF7A00' : '#00B894' }}>{totalVektor > 0 ? `${Math.round((vektorTerkendali / totalVektor) * 100)}%` : '-'}</b> Vektor Terkendali</span>
          <MCURefreshButton loading={loading} onClick={() => void loadData()} />
        </div>
      </div>

      {error && (
        <div style={{ padding: '6px 12px', borderRadius: 8, background: 'rgba(255,45,45,0.08)', color: '#b3261e', fontSize: 11 }}>
          {error}
        </div>
      )}

      {/* ── BARIS 1: Kualitas Air, Fasilitas Sanitasi & Vektor (3 Kartu) ── */}
      <div className="mcu-grid-3 mcu-live-chart-row">
        {/* CARD 1: Kepatuhan Kualitas Air Minum & Bersih */}
        <MCUChartCard
          title="Kualitas Air Minum & Bersih"
          subtitle="Permenkes No. 2 Tahun 2023 (E. Coli 0 CFU, TDS ≤500, pH 6.5–8.5)"
          className="glow-teal"
        >
          {totalAir > 0 ? (
            <MCUChart
              type="doughnut"
              labels={['Memenuhi Standar Baku Mutu', 'Perlu Treatment / Uji Ulang']}
              values={[airMinumPatuh, airMinumUjiUlang]}
              colors={['#00B894', '#FF7A00']}
              centerText={`${Math.round((airMinumPatuh / totalAir) * 100)}%`}
              percentLabels
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted-foreground)', gap: 6 }}>
              <Droplets size={28} style={{ opacity: 0.3 }} />
              <span style={{ fontSize: 11 }}>Belum ada data uji kualitas air</span>
            </div>
          )}
        </MCUChartCard>

        {/* CARD 2: Rasio & Kecukupan Toilet Pekerja Tambang */}
        <MCUChartCard
          title="Rasio Toilet & Fasilitas Cuci"
          subtitle="Permenaker 5/2018 Pasal 34 (Pria 1:40, Wanita 1:25 & Air Mengalir)"
          className="glow-coral"
        >
          {totalToilet > 0 ? (
            <MCUChart
              type="doughnut"
              labels={['Rasio Standar Terpenuhi', 'Perlu Penambahan Fasilitas']}
              values={[toiletMemenuhi, toiletKurang]}
              colors={['#00B894', '#FF7A00']}
              centerText={`${Math.round((toiletMemenuhi / totalToilet) * 100)}%`}
              percentLabels
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted-foreground)', gap: 6 }}>
              <Droplets size={28} style={{ opacity: 0.3 }} />
              <span style={{ fontSize: 11 }}>Belum ada data checklist toilet</span>
            </div>
          )}
        </MCUChartCard>

        {/* CARD 3: Pengendalian Vektor & Hama Lingkungan */}
        <MCUChartCard
          title="Pengendalian Vektor & Hama"
          subtitle="Permenkes 48/2016 (Indeks Jentik, Beban Lalat & Tikus di Camp/Mess)"
          className="glow-orange"
        >
          {totalVektor > 0 ? (
            <MCUChart
              type="doughnut"
              labels={['Populasi Vektor Terkendali', 'Perlu Fogging / Pest Control']}
              values={[vektorTerkendali, vektorPerluPestControl]}
              colors={['#00B894', '#FF2D2D']}
              centerText={`${Math.round((vektorTerkendali / totalVektor) * 100)}%`}
              percentLabels
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted-foreground)', gap: 6 }}>
              <Droplets size={28} style={{ opacity: 0.3 }} />
              <span style={{ fontSize: 11 }}>Belum ada data inspeksi vektor</span>
            </div>
          )}
        </MCUChartCard>
      </div>

      {/* ── BARIS 2: Pengelolaan Sampah, Kepatuhan Site & Pilar Sanitasi ─── */}
      <div className="mcu-grid-3 mcu-live-chart-row">
        {/* CARD 4: Pewadahan & Pengelolaan Sampah Tempat Kerja */}
        <MCUChartCard
          title="Pewadahan & Pengelolaan Sampah"
          subtitle="Permenaker 5/2018 Pasal 37 (Pemilahan Organik/Anorganik & Bertutup)"
          className="glow-amber"
        >
          {totalSampah > 0 ? (
            <MCUChart
              type="doughnut"
              labels={['Pewadahan Terpilah & Rapi', 'Over-Capacity / Tidak Terpilah']}
              values={[sampahTerpilah, sampahPerluPerbaikan]}
              colors={['#00B894', '#FF7A00']}
              centerText={`${Math.round((sampahTerpilah / totalSampah) * 100)}%`}
              percentLabels
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted-foreground)', gap: 6 }}>
              <Droplets size={28} style={{ opacity: 0.3 }} />
              <span style={{ fontSize: 11 }}>Belum ada data pengelolaan sampah</span>
            </div>
          )}
        </MCUChartCard>

        {/* CARD 5: Skor Kepatuhan Sanitasi per Jobsite */}
        <MCUChartCard
          title="Skor Sanitasi per Jobsite"
          subtitle="Kepatuhan Fasilitas Sanitasi Seluruh Jobsite (%)"
          className="glow-steel"
        >
          {perSiteKepatuhan.length > 0 ? (
            <MCUChart
              type="bar"
              horizontal
              labels={perSiteKepatuhan.map((p) => p.site)}
              values={perSiteKepatuhan.map((p) => p.skor)}
              colors={perSiteKepatuhan.map((p) => (p.skor >= 85 ? '#00B894' : p.skor >= 70 ? '#FF7A00' : '#FF2D2D'))}
              legendLabel="Skor Kepatuhan (%)"
            />
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted-foreground)', gap: 6 }}>
              <Droplets size={28} style={{ opacity: 0.3 }} />
              <span style={{ fontSize: 11 }}>Belum ada data sanitasi per jobsite</span>
            </div>
          )}
        </MCUChartCard>

        {/* CARD 6: Sebaran Ketidaksesuaian 4 Pilar Sanitasi */}
        <MCUChartCard
          title="Ketidaksesuaian 4 Pilar Sanitasi"
          subtitle="Distribusi Temuan Lapangan Berdasarkan Pilar Higiene"
          className="glow-teal"
        >
          {airMinumUjiUlang + toiletKurang + vektorPerluPestControl + sampahPerluPerbaikan > 0 ? (
            <MCUChart
              type="doughnut"
              labels={['Kualitas Air Minum', 'Toilet & Kebersihan', 'Vektor Penyakit', 'Pengelolaan Sampah']}
              values={[airMinumUjiUlang, toiletKurang, vektorPerluPestControl, sampahPerluPerbaikan]}
              colors={['#3498DB', '#F1C40F', '#FF2D2D', '#FF7A00']}
              centerText={String(airMinumUjiUlang + toiletKurang + vektorPerluPestControl + sampahPerluPerbaikan)}
              percentLabels
            />
          ) : totalAir + totalToilet + totalVektor + totalSampah > 0 ? (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: '#00B894', gap: 6 }}>
              <CheckCircle2 size={32} />
              <span style={{ fontSize: 12, fontWeight: 700 }}>Nol Temuan 4 Pilar</span>
              <span style={{ fontSize: 10, color: 'var(--muted-foreground)' }}>Seluruh pilar sanitasi dalam kondisi sesuai</span>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--muted-foreground)', gap: 6 }}>
              <Droplets size={28} style={{ opacity: 0.3 }} />
              <span style={{ fontSize: 11 }}>Belum ada data 4 pilar sanitasi</span>
            </div>
          )}
        </MCUChartCard>
      </div>
    </div>
  );
}
