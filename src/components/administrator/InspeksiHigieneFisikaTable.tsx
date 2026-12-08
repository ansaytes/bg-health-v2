'use client';

// Administrator > Higiene Industri > Riwayat Pengukuran Fisika & Kimia
// Rekapitulasi sesi pengukuran ISBB, getaran, dan bahan kimia beserta status
// kepatuhan NAB. Ditampilkan di panel tabel melalui tombol panah navigasi.

import { useCallback, useEffect, useState } from 'react';
import { ClipboardCheck, RefreshCw } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { Btn, SITES, fmtDate, tableStyle, tdStyle, thStyle } from './hc-ergo-ui';

interface TitikHasil {
  kode: string;
  hasil: {
    status: 'memenuhi' | 'tidak-memenuhi' | 'tidak-dinilai';
    isbb?: number | null;
    nilai?: number | null;
    nab?: number | null;
    parameter?: string;
    satuan?: string;
    konteks?: string;
  };
}

interface Sesi {
  id: string;
  site: string;
  area: string;
  jenis: 'ISBB' | 'GETARAN' | 'KIMIA';
  tanggal: string;
  pengukur: string | null;
  alat: string | null;
  catatan: string | null;
  hasilTitik: TitikHasil[];
  tidakMemenuhi: number;
  dinilaiCount: number;
}

const JENIS_LABEL: Record<string, string> = {
  ISBB: 'ISBB / WBGT',
  GETARAN: 'Getaran',
  KIMIA: 'Bahan Kimia',
};

export default function InspeksiHigieneFisikaTable() {
  const [site, setSite] = useState('');
  const [jenis, setJenis] = useState('');
  const [rows, setRows] = useState<Sesi[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<Sesi | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (site) qs.set('site', site);
      if (jenis) qs.set('jenis', jenis);
      const r = await authFetch(`/api/higiene?${qs.toString()}`) as { data?: Sesi[]; tabelSiap?: boolean };
      setRows(Array.isArray(r.data) ? r.data : []);
    } catch {
      setRows([]);
    } finally {
      setLoading(false);
    }
  }, [site, jenis]);

  useEffect(() => { void load(); }, [load]);

  const totalSesi = rows.length;
  const sesiBermasalah = rows.filter((r) => r.tidakMemenuhi > 0).length;
  const totalTitik = rows.reduce((a, r) => a + r.hasilTitik.length, 0);
  const titikTidak = rows.reduce((a, r) => a + r.tidakMemenuhi, 0);

  return (
    <div className="admin-scroll-body" style={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%' }}>
      <div className="admin-form-inner">
        <div style={{ marginBottom: 8 }}>
          <h1 className="admin-form-title">Riwayat Pengukuran ISBB, Getaran &amp; Bahan Kimia</h1>
          <p className="admin-form-subtitle">
            Catatan sesi pengukuran faktor fisika &amp; kimia lingkungan kerja beserta kepatuhan terhadap NAB.
          </p>
        </div>

        <div className="kunjungan-filter-bar" style={{ marginBottom: 12 }}>
          <select className="admin-filter-select" value={site} onChange={(e) => setSite(e.target.value)}>
            <option value="">Semua Job Site</option>
            {SITES.map((s) => <option key={s} value={s}>{s}</option>)}
          </select>
          <select className="admin-filter-select" value={jenis} onChange={(e) => setJenis(e.target.value)}>
            <option value="">Semua Jenis</option>
            <option value="ISBB">ISBB / WBGT</option>
            <option value="GETARAN">Getaran</option>
            <option value="KIMIA">Bahan Kimia</option>
          </select>
          <button type="button" onClick={() => void load()} disabled={loading} className="mcu-dashboard-refresh">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
          <div className="kunjungan-total-right" style={{ display: 'flex', gap: 14, fontSize: 11.5 }}>
            <span>Sesi: <b>{totalSesi}</b></span>
            <span>Titik: <b>{totalTitik}</b></span>
            <span>Titik Tidak Memenuhi: <b style={{ color: titikTidak ? '#C02626' : '#0F7B5F' }}>{titikTidak}</b></span>
            <span>Sesi Bermasalah: <b style={{ color: sesiBermasalah ? '#B45309' : '#0F7B5F' }}>{sesiBermasalah}</b></span>
          </div>
        </div>

        <div className="admin-form-card" style={{ overflow: 'auto' }}>
          {!rows.length ? (
            <p style={{ fontSize: 12, color: 'var(--muted-foreground)', padding: '16px 8px', margin: 0 }}>
              <ClipboardCheck size={14} style={{ verticalAlign: -2, marginRight: 6 }} />
              Belum ada pengukuran higiene industri fisika/kimia yang tercatat.
            </p>
          ) : (
            <table style={tableStyle}>
              <thead>
                <tr>
                  {['Tanggal', 'Job Site', 'Area', 'Jenis', 'Titik', 'Memenuhi', 'Tidak Memenuhi', 'Pengukur', 'Detail'].map((h) => (
                    <th key={h} style={thStyle}>{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.map((r) => (
                  <tr key={r.id}>
                    <td style={tdStyle}>{fmtDate(r.tanggal)}</td>
                    <td style={{ ...tdStyle, fontWeight: 700 }}>{r.site}</td>
                    <td style={tdStyle}>{r.area}</td>
                    <td style={tdStyle}>{JENIS_LABEL[r.jenis] ?? r.jenis}</td>
                    <td style={tdStyle}>{r.hasilTitik.length}</td>
                    <td style={{ ...tdStyle, color: '#0F7B5F' }}>{r.dinilaiCount - r.tidakMemenuhi}</td>
                    <td style={{ ...tdStyle, fontWeight: 800, color: r.tidakMemenuhi ? '#C02626' : 'inherit' }}>{r.tidakMemenuhi}</td>
                    <td style={tdStyle}>{r.pengukur ?? '-'}</td>
                    <td style={tdStyle}>
                      <Btn onClick={() => setDetail(detail?.id === r.id ? null : r)} style={{ height: 22, fontSize: 10 }}>
                        {detail?.id === r.id ? 'Tutup' : 'Lihat'}
                      </Btn>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}

          {detail && (
            <div style={{ marginTop: 10, borderTop: '1px solid var(--border)', paddingTop: 10 }}>
              <div style={{ fontSize: 12, fontWeight: 800, marginBottom: 6 }}>
                Detail {JENIS_LABEL[detail.jenis]}: {detail.area} ({fmtDate(detail.tanggal)})
              </div>
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={thStyle}>Titik</th>
                    <th style={thStyle}>Hasil</th>
                    <th style={thStyle}>NAB</th>
                    <th style={thStyle}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {detail.hasilTitik.map((t, i) => (
                    <tr key={`${t.kode}-${i}`}>
                      <td style={{ ...tdStyle, fontWeight: 700 }}>{t.kode}</td>
                      <td style={tdStyle}>
                        {t.hasil.isbb != null ? `${t.hasil.isbb} Â°C`
                          : t.hasil.nilai != null ? `${t.hasil.nilai} ${t.hasil.satuan ?? ''}`
                            : '-'}
                      </td>
                      <td style={tdStyle}>
                        {t.hasil.nab != null ? `â‰¤ ${t.hasil.nab} ${t.hasil.satuan ?? ''}` : '-'}
                      </td>
                      <td style={{
                        ...tdStyle, fontWeight: 700,
                        color: t.hasil.status === 'memenuhi' ? '#0F7B5F' : t.hasil.status === 'tidak-memenuhi' ? '#C02626' : 'var(--muted-foreground)',
                      }}>
                        {t.hasil.status === 'memenuhi' ? 'âœ“ Memenuhi' : t.hasil.status === 'tidak-memenuhi' ? 'âœ— Tidak Memenuhi' : 'Belum Dinilai'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
