'use client';

// Administrator > Evaluasi Efektivitas Pengendalian (ISO 45001:2018 klausul
// 9.1.2 dan 10.2): catat nilai sebelum dan sesudah tindakan pengendalian,
// lalu nilai apakah paparan atau risiko benar-benar turun.
//
// File ini memuat dua halaman panel:
//   EvaluasiPengendalianForm  = form input (halaman pertama panel)
//   EvaluasiPengendalianTable = daftar evaluasi + ringkasan (halaman kedua,
//   terbuka lewat pager navigasi, pola yang sama dengan Review MCU)
//
// "Menurun" tetapi masih di atas NAB tetap dihitung TIDAK EFEKTIF: itu masih
// temuan terbuka, bukan pengendalian yang berhasil.

import { useState } from 'react';
import { Loader2, Save } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { useMCUStore } from '@/lib/store';
import { Btn, Field, Section, SITES, grid4, smallInput } from './hc-ergo-ui';
import {
  SUMBER_EVALUASI_LABEL,
  type HasilEfektivitas,
  type SumberEvaluasi,
} from '@/lib/pengendalian-efektivitas';


export default function EvaluasiPengendalianForm({ onTersimpan }: { onTersimpan?: () => void }) {
  const store = useMCUStore();

  const [site, setSite] = useState('Head Office');
  const [sumber, setSumber] = useState<SumberEvaluasi>('HIGIENE_ISBB');
  const [parameter, setParameter] = useState('');
  const [referensi, setReferensi] = useState('');
  const [satuan, setSatuan] = useState('');
  const [awal, setAwal] = useState('');
  const [akhir, setAkhir] = useState('');
  const [ambang, setAmbang] = useState('');
  const [tglAwal, setTglAwal] = useState('');
  const [tglAkhir, setTglAkhir] = useState('');
  const [keterangan, setKeterangan] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const [pesan, setPesan] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    if (!parameter.trim()) {
      setPesan({ kind: 'err', text: 'Parameter wajib diisi.' });
      return;
    }
    setMenyimpan(true);
    setPesan(null);
    try {
      const r = await authFetch('/api/pengendalian/evaluasi', {
        method: 'POST',
        body: JSON.stringify({
          sumber, site, parameter: parameter.trim(), jenis_referensi: referensi, satuan,
          nilai_awal: awal, nilai_akhir: akhir, ambang,
          tanggal_awal: tglAwal || null, tanggal_akhir: tglAkhir || null, keterangan,
        }),
      }) as { hasil?: HasilEfektivitas };
      store.showToast(`Evaluasi tersimpan (status ${r.hasil?.status ?? 'dinilai'}).`, 'success');
      setPesan({
        kind: r.hasil?.status === 'tidak_efektif' ? 'err' : 'ok',
        text: r.hasil?.keterangan ?? 'Evaluasi tersimpan.',
      });
      setParameter(''); setReferensi(''); setSatuan(''); setAwal(''); setAkhir(''); setAmbang(''); setKeterangan('');
      onTersimpan?.();
    } catch (err) {
      setPesan({ kind: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan evaluasi.' });
    } finally {
      setMenyimpan(false);
    }
  }

  return (
    <div className="admin-scroll-body" style={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%' }}>
      <div className="admin-form-inner">
        <div style={{ marginBottom: 8 }}>
          <h1 className="admin-form-title">Evaluasi Efektivitas Pengendalian</h1>
          <p className="admin-form-subtitle">
            ISO 45001:2018 klausul 9.1.2 dan 10.2: bukti bahwa tindakan pengendalian menurunkan paparan atau risiko, bukan sekadar ditutup. Daftar hasil evaluasi ada di halaman Daftar Evaluasi.
          </p>
        </div>

        {pesan && (
          <div style={{
            marginBottom: 12, padding: '8px 12px', borderRadius: 8, fontSize: 12, fontWeight: 600,
            background: pesan.kind === 'ok' ? 'rgba(0,184,148,0.1)' : 'rgba(255,45,45,0.1)',
            color: pesan.kind === 'ok' ? '#0F7B5F' : '#C02626',
            border: `1px solid ${pesan.kind === 'ok' ? '#0F7B5F' : '#C02626'}`,
          }}>{pesan.text}</div>
        )}

        <form onSubmit={simpan}>
          <Section title="Catat Evaluasi Sebelum-Sesudah">
            <div style={grid4}>
              <Field label="Job Site">
                <select className="admin-input" style={smallInput} value={site} onChange={(e) => setSite(e.target.value)}>
                  {SITES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Sumber Pengendalian">
                <select className="admin-input" style={smallInput} value={sumber} onChange={(e) => setSumber(e.target.value as SumberEvaluasi)}>
                  {(Object.keys(SUMBER_EVALUASI_LABEL) as SumberEvaluasi[]).map((s) => (
                    <option key={s} value={s}>{SUMBER_EVALUASI_LABEL[s]}</option>
                  ))}
                </select>
              </Field>
              <Field label="Parameter *">
                <input required className="admin-input" style={smallInput} value={parameter} onChange={(e) => setParameter(e.target.value)} placeholder="mis. ISBB / Leq dB(A) / Skor sanitasi" />
              </Field>
              <Field label="Satuan">
                <input className="admin-input" style={smallInput} value={satuan} onChange={(e) => setSatuan(e.target.value)} placeholder="°C / dB(A) / %" />
              </Field>
            </div>
            <div style={{ ...grid4, marginTop: 10 }}>
              <Field label="Nilai Sebelum">
                <input type="number" step="any" className="admin-input" style={smallInput} value={awal} onChange={(e) => setAwal(e.target.value)} />
              </Field>
              <Field label="Nilai Sesudah">
                <input type="number" step="any" className="admin-input" style={smallInput} value={akhir} onChange={(e) => setAkhir(e.target.value)} />
              </Field>
              <Field label="Ambang / NAB (opsional)">
                <input type="number" step="any" className="admin-input" style={smallInput} value={ambang} onChange={(e) => setAmbang(e.target.value)} />
              </Field>
              <Field label="Referensi PICA / Sesi">
                <input className="admin-input" style={smallInput} value={referensi} onChange={(e) => setReferensi(e.target.value)} placeholder="No. PICA / ID sesi" />
              </Field>
            </div>
            <div style={{ ...grid4, marginTop: 10 }}>
              <Field label="Tanggal Sebelum">
                <input type="date" className="admin-input" style={smallInput} value={tglAwal} onChange={(e) => setTglAwal(e.target.value)} />
              </Field>
              <Field label="Tanggal Sesudah">
                <input type="date" className="admin-input" style={smallInput} value={tglAkhir} onChange={(e) => setTglAkhir(e.target.value)} />
              </Field>
              <Field label="Keterangan" full>
                <input className="admin-input" style={smallInput} value={keterangan} onChange={(e) => setKeterangan(e.target.value)} placeholder="Tindakan yang dievaluasi" />
              </Field>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 12 }}>
              <Btn kind="primary" size="md" type="submit" disabled={menyimpan}>
                {menyimpan ? <Loader2 size={14} className="animate-spin" aria-hidden="true" /> : <Save size={14} aria-hidden="true" />} Simpan Evaluasi
              </Btn>
            </div>
          </Section>
        </form>
      </div>
    </div>
  );
}
