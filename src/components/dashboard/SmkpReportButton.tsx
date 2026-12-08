'use client';

import { useState } from 'react';
import { Download, FileText, Printer, X } from 'lucide-react';

import { authFetch } from '@/lib/api-client';

interface LaporanSmkpResponse {
  site: string;
  periode: string;
  dihasilkanPada: string;
  statistik: {
    rataManPower: number;
    totalManHours: number;
    kunjunganKlinik: number;
    absensiSakit: number;
    rkk: number;
    cmr: number;
    mfr: number;
    ssr: number;
    asr: number;
    frPak: number;
    kaptk: number;
  };
  fitToWork: { total: number; fit: number; note: number; unfit: number; persenFit: number };
  higieneSesi: number;
  pakTotal: number;
  legalitas: { total: number; aktif: number; kedaluwarsa: number };
}

export default function SmkpReportButton({ site, tahun }: { site: string; tahun: number }) {
  const [open, setOpen] = useState(false);
  const [triwulan, setTriwulan] = useState('all');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  async function ambilData(): Promise<LaporanSmkpResponse | null> {
    setLoading(true);
    setError('');
    try {
      const qs = new URLSearchParams({
        site,
        tahun: String(tahun),
        triwulan,
      });
      return await authFetch(`/api/laporan-smkp?${qs.toString()}`) as unknown as LaporanSmkpResponse;
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal membuat laporan SMKP.');
      return null;
    } finally {
      setLoading(false);
    }
  }

  async function handleUnduhCsv() {
    const d = await ambilData();
    if (!d) return;
    const baris = [
      ['Laporan Pengelolaan Kesehatan Kerja (Kepdirjen Minerba 185 & SMKP)'],
      ['Site', d.site],
      ['Periode', d.periode],
      [],
      ['Indikator', 'Nilai'],
      ['Rata-rata Man Power', String(d.statistik.rataManPower)],
      ['Total Man Hours', String(d.statistik.totalManHours)],
      ['Kunjungan Klinik', String(d.statistik.kunjunganKlinik)],
      ['Hari Absensi Sakit', String(d.statistik.absensiSakit)],
      ['RKK - Rasio Kelayakan Kerja (%)', String(d.statistik.rkk)],
      ['CMR - Crude Morbidity Rate (%)', String(d.statistik.cmr)],
      ['MFR - Morbidity Frequency Rate', String(d.statistik.mfr)],
      ['SSR - Sickness Severity Rate', String(d.statistik.ssr)],
      ['ASR - Absence Severity Rate', String(d.statistik.asr)],
      ['FR PAK', String(d.statistik.frPak)],
      ['KAPTK (Kejadian Akibat Penyakit Tenaga Kerja)', String(d.statistik.kaptk)],
      ['Fit-to-Work Total Cek', String(d.fitToWork.total)],
      ['Fit To Work (%)', String(d.fitToWork.persenFit)],
      ['Fit With Note', String(d.fitToWork.note)],
      ['Currently Unfit', String(d.fitToWork.unfit)],
      ['Sesi Pengukuran Higiene (ISBB/Getaran/Kimia)', String(d.higieneSesi)],
      ['Kasus Register PAK', String(d.pakTotal)],
      ['Legalitas Personel Aktif / Total', `${d.legalitas.aktif} / ${d.legalitas.total}`],
    ];
    const csv = baris.map((r) => r.map((c) => `"${String(c).replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `Laporan-SMKP-Kesehatan-Kerja-${d.site.replace(/\s+/g, '-')}-${tahun}-${triwulan}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  async function handleCetak() {
    const d = await ambilData();
    if (!d) return;
    const win = window.open('', '_blank', 'width=900,height=700');
    if (!win) {
      setError('Pop-up diblokir browser. Izinkan pop-up untuk mencetak laporan.');
      return;
    }
    win.document.write(`<!DOCTYPE html>
<html lang="id">
<head>
<meta charset="utf-8" />
<title>Laporan Kesehatan Kerja SMKP — ${d.site}</title>
<style>
  body { font-family: Arial, sans-serif; color: #111; margin: 28px; font-size: 12px; }
  h1 { font-size: 16px; margin: 0 0 4px; }
  .sub { color: #555; font-size: 11px; margin-bottom: 16px; }
  table { width: 100%; border-collapse: collapse; margin-bottom: 18px; }
  th, td { border: 1px solid #ccc; padding: 6px 8px; text-align: left; }
  th { background: #f3f4f6; font-size: 11px; }
  td.num { text-align: right; font-weight: bold; }
  .ttd { display: grid; grid-template-columns: 1fr 1fr; gap: 40px; margin-top: 32px; text-align: center; }
  .ttd-box { padding-top: 56px; border-top: 1px solid #333; margin: 0 24px; font-size: 11px; }
</style>
</head>
<body>
  <h1>LAPORAN PENGELOLAAN KESEHATAN KERJA PERTAMBANGAN</h1>
  <div class="sub">Acuan: Kepdirjen Minerba No. 185.K/37.04/DJB/2019 &amp; SMKP · Site: <b>${d.site}</b> · Periode: <b>${d.periode}</b></div>

  <table>
    <thead><tr><th colspan="2">I. Statistik Kesehatan Kerja</th></tr></thead>
    <tbody>
      <tr><td>Rata-rata Tenaga Kerja (Man Power)</td><td class="num">${d.statistik.rataManPower}</td></tr>
      <tr><td>Total Jam Kerja (Man Hours)</td><td class="num">${d.statistik.totalManHours.toLocaleString('id-ID')}</td></tr>
      <tr><td>Rasio Kelayakan Kerja (RKK)</td><td class="num">${d.statistik.rkk}%</td></tr>
      <tr><td>Crude Morbidity Rate (CMR)</td><td class="num">${d.statistik.cmr}%</td></tr>
      <tr><td>Morbidity Frequency Rate (MFR)</td><td class="num">${d.statistik.mfr}</td></tr>
      <tr><td>Sickness Severity Rate (SSR) / Absence Severity Rate (ASR)</td><td class="num">${d.statistik.ssr} / ${d.statistik.asr}</td></tr>
      <tr><td>Frequency Rate PAK (FR PAK) / KAPTK</td><td class="num">${d.statistik.frPak} / ${d.statistik.kaptk}</td></tr>
    </tbody>
  </table>

  <table>
    <thead><tr><th colspan="2">II. Kesiapan Kerja, Higiene Industri, PAK &amp; Legalitas</th></tr></thead>
    <tbody>
      <tr><td>Fit-to-Work Pre-Shift (Total Cek / % Fit To Work)</td><td class="num">${d.fitToWork.total} (${d.fitToWork.persenFit}%)</td></tr>
      <tr><td>Fit With Note / Currently Unfit</td><td class="num">${d.fitToWork.note} / ${d.fitToWork.unfit}</td></tr>
      <tr><td>Sesi Pengukuran Higiene Industri (ISBB, Getaran, Kimia)</td><td class="num">${d.higieneSesi} sesi</td></tr>
      <tr><td>Kasus Register PAK pada Periode</td><td class="num">${d.pakTotal} kasus</td></tr>
      <tr><td>Legalitas Personel Kesehatan &amp; Higiene (Aktif / Kedaluwarsa)</td><td class="num">${d.legalitas.aktif} / ${d.legalitas.kedaluwarsa}</td></tr>
    </tbody>
  </table>

  <div class="ttd">
    <div><div style="margin-bottom:4px;font-size:11px;">Disusun oleh,</div><div class="ttd-box">Dokter Perusahaan / Penanggung Jawab Kesehatan Kerja</div></div>
    <div><div style="margin-bottom:4px;font-size:11px;">Disetujui oleh,</div><div class="ttd-box">Kepala Teknik Tambang (KTT)</div></div>
  </div>
  <script>window.onload = function() { window.print(); };</script>
</body>
</html>`);
    win.document.close();
  }

  return (
    <>
      <button
        type="button"
        onClick={() => setOpen(true)}
        style={{
          marginLeft: 'auto',
          display: 'inline-flex',
          alignItems: 'center',
          gap: 6,
          height: 28,
          padding: '0 10px',
          borderRadius: 6,
          border: '1px solid var(--border)',
          background: 'var(--card)',
          color: 'var(--foreground)',
          fontSize: 11,
          fontWeight: 600,
        }}
      >
        <FileText size={13} color="#ff4d00" aria-hidden="true" />
        Laporan SMKP
      </button>

      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Ekspor Laporan SMKP"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 90,
            background: 'rgba(0,0,0,0.45)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: 16,
          }}
        >
          <div style={{ width: '100%', maxWidth: 420, background: 'var(--card)', border: '1px solid var(--border)', borderRadius: 12, padding: 18, display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div>
                <h2 style={{ fontSize: 14, fontWeight: 700, margin: 0 }}>Ekspor Laporan Baku SMKP</h2>
                <p style={{ fontSize: 11, color: 'var(--muted-foreground)', margin: 0 }}>Site: {site} · Tahun {tahun}</p>
              </div>
              <button type="button" onClick={() => setOpen(false)} aria-label="Tutup" style={{ border: 'none', background: 'transparent', padding: 4 }}>
                <X size={16} />
              </button>
            </div>

            <label style={{ display: 'flex', flexDirection: 'column', gap: 4, fontSize: 12, fontWeight: 600 }}>
              Periode Laporan
              <select
                value={triwulan}
                onChange={(e) => setTriwulan(e.target.value)}
                style={{ height: 34, padding: '0 10px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12 }}
              >
                <option value="all">Tahunan ({tahun})</option>
                <option value="1">Triwulan I (Jan–Mar {tahun})</option>
                <option value="2">Triwulan II (Apr–Jun {tahun})</option>
                <option value="3">Triwulan III (Jul–Sep {tahun})</option>
                <option value="4">Triwulan IV (Okt–Des {tahun})</option>
              </select>
            </label>

            {error && <div style={{ fontSize: 11.5, color: '#B91C1C' }}>{error}</div>}

            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end', marginTop: 4 }}>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleUnduhCsv()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 12px', borderRadius: 8, border: '1px solid var(--border)', background: 'var(--background)', fontSize: 12, fontWeight: 600 }}
              >
                <Download size={13} /> Unduh CSV
              </button>
              <button
                type="button"
                disabled={loading}
                onClick={() => void handleCetak()}
                style={{ display: 'inline-flex', alignItems: 'center', gap: 6, height: 34, padding: '0 14px', borderRadius: 8, border: 'none', background: '#ff4d00', color: '#fff', fontSize: 12, fontWeight: 600 }}
              >
                <Printer size={13} /> {loading ? 'Menyiapkan...' : 'Cetak / PDF'}
              </button>
            </div>
          </div>
        </div>
      )}
    </>
  );
}
