'use client';

// Administrator > Evaluasi Pengendalian > Daftar Evaluasi (halaman panel kedua)
// Dibuka lewat pager navigasi, pola yang sama dengan panel Review MCU.

import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, RefreshCw, XCircle } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import {
  Btn, fmtDate, Section, tableStyle, tdStyle, thStyle,
} from './hc-ergo-ui';
import {
  SUMBER_EVALUASI_LABEL,
  type BarisEvaluasi,
  type HasilEfektivitas,
  type RingkasanEfektivitas,
} from '@/lib/pengendalian-efektivitas';

interface Baris extends BarisEvaluasi {
  id: string;
  hasil?: HasilEfektivitas;
}

// Shade gelap supaya teks status lolos 4.5:1 di atas kartu.
const WARNA_STATUS: Record<string, string> = {
  efektif: '#0F7B5F',
  tidak_efektif: '#C02626',
};

export default function EvaluasiPengendalianTable({ refreshSignal = 0 }: { refreshSignal?: number }) {
  const [rows, setRows] = useState<Baris[]>([]);
  const [ringkasan, setRingkasan] = useState<RingkasanEfektivitas | null>(null);
  const [tabelSiap, setTabelSiap] = useState(true);
  const [catatan, setCatatan] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const muat = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await authFetch('/api/pengendalian/evaluasi') as {
        data?: Baris[];
        ringkasan?: RingkasanEfektivitas;
        tabelSiap?: boolean;
        catatan?: string;
      };
      setRows(Array.isArray(r.data) ? r.data : []);
      setRingkasan(r.ringkasan ?? null);
      setTabelSiap(r.tabelSiap !== false);
      setCatatan(r.catatan ?? '');
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Gagal memuat daftar evaluasi.');
    } finally {
      setLoading(false);
    }
  }, []);

  // refreshSignal naik setiap form menyimpan, sehingga daftar ikut segar.
  useEffect(() => { void muat(); }, [muat, refreshSignal]);
  const warnaStatus = (s?: string) => (WARNA_STATUS[s ?? ''] ?? 'var(--muted-foreground)');

  return (
    <div className="admin-scroll-body" style={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%' }}>
      <div className="admin-form-inner">
        <div style={{ marginBottom: 8 }}>
          <h1 className="admin-form-title">Daftar Evaluasi Efektivitas Pengendalian</h1>
          <p className="admin-form-subtitle">
            Hasil evaluasi sebelum-sesudah tindakan pengendalian per sumber, dengan tingkat keefektifan keseluruhan.
          </p>
        </div>

        {!tabelSiap && (
          <div style={{ marginBottom: 12, padding: '9px 12px', borderRadius: 8, background: 'rgba(217,119,6,0.12)', border: '1px solid rgba(217,119,6,0.35)', color: '#8A5A00', fontSize: 11.5 }}>
            {catatan || 'Tabel evaluasi pengendalian belum tersedia di database.'}
          </div>
        )}

        {error && (
          <div style={{ marginBottom: 12, padding: '9px 12px', borderRadius: 8, background: 'rgba(255,45,45,0.1)', border: '1px solid #C02626', color: '#C02626', fontSize: 11.5 }}>
            {error} Periksa koneksi lalu tekan Refresh.
          </div>
        )}

        {ringkasan && (
          <div className="kunjungan-filter-bar" style={{ marginBottom: 12 }}>
            <div className="kunjungan-total-right" style={{ display: 'flex', gap: 16, fontSize: 11.5, flexWrap: 'wrap' }}>
              <span>Total Evaluasi: <b>{ringkasan.total}</b></span>
              <span>Efektif: <b style={{ color: WARNA_STATUS.efektif }}>{ringkasan.efektif}</b></span>
              <span>Tidak Efektif: <b style={{ color: ringkasan.tidakEfektif ? WARNA_STATUS.tidak_efektif : WARNA_STATUS.efektif }}>{ringkasan.tidakEfektif}</b></span>
              <span>Belum Dinilai: <b style={{ color: 'var(--muted-foreground)' }}>{ringkasan.belumDinilai}</b></span>
              <span>Tingkat Efektivitas: <b style={{ color: ringkasan.persenEfektif >= 85 ? WARNA_STATUS.efektif : '#B45309' }}>{ringkasan.persenEfektif}%</b></span>
            </div>
          </div>
        )}
        <Section title="Daftar Evaluasi Efektivitas">
          <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 11.5, color: 'var(--muted-foreground)' }}>Semua sumber pengendalian</span>
            <Btn onClick={() => void muat()} disabled={loading} style={{ height: 26, fontSize: 10.5 }}>
              <RefreshCw size={12} className={loading ? 'animate-spin' : ''} aria-hidden="true" /> Refresh
            </Btn>
          </div>
          {loading && !rows.length ? (
            <p style={{ fontSize: 12, color: 'var(--muted-foreground)', margin: 0 }}>Memuat daftar evaluasi...</p>
          ) : !rows.length ? (
            <p style={{ fontSize: 12, color: 'var(--muted-foreground)', margin: 0 }}>
              Belum ada evaluasi efektivitas pengendalian. Isi lewat halaman Form Evaluasi.
            </p>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={tableStyle}>
                <thead>
                  <tr>
                    {['Tanggal', 'Sumber', 'Parameter', 'Sebelum', 'Sesudah', 'Ambang', 'Status', 'Keterangan'].map((h) => (
                      <th key={h} style={thStyle}>{h}</th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r) => {
                    const h = r.hasil;
                    return (
                      <tr key={r.id}>
                        <td style={tdStyle}>{fmtDate(r.tanggal_akhir ?? (r as unknown as { created_at?: string }).created_at ?? null)}</td>
                        <td style={tdStyle}>{SUMBER_EVALUASI_LABEL[r.sumber as string] ?? r.sumber}</td>
                        <td style={{ ...tdStyle, fontWeight: 700 }}>{r.parameter}{r.satuan ? ` (${r.satuan})` : ''}</td>
                        <td style={tdStyle}>{r.nilai_awal ?? '-'}</td>
                        <td style={tdStyle}>{r.nilai_akhir ?? '-'}</td>
                        <td style={tdStyle}>{r.ambang ?? '-'}</td>
                        <td style={{ ...tdStyle, fontWeight: 700, color: warnaStatus(h?.status) }}>
                          {h?.status === 'efektif' ? <><CheckCircle2 size={12} style={{ verticalAlign: -2 }} aria-hidden="true" /> Efektif</>
                            : h?.status === 'tidak_efektif' ? <><XCircle size={12} style={{ verticalAlign: -2 }} aria-hidden="true" /> Tidak Efektif</>
                              : 'Belum Dinilai'}
                        </td>
                        <td style={{ ...tdStyle, fontSize: 10.5 }}>{r.keterangan || h?.keterangan || '-'}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Section>
      </div>
    </div>
  );
}