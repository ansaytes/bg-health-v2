'use client';

// Administrator > Higiene Industri > form pengukuran ISBB/WBGT, Getaran,
// atau Bahan Kimia.
//
// ACUAN
//  â€¢ Permenaker 5/2018 Lampiran I: faktor fisika (tekanan panas ISBB,
//    getaran tangan-lengan dan seluruh tubuh).
//  â€¢ Permenaker 5/2018 Lampiran II: faktor kimia (NAB per parameter).
//  â€¢ Permenkes 48/2016 Tabel 1: serat asbes.
//
// Faktor sedang diukur ditentukan oleh tab induk modul Higiene Industri
// (prop jenisAwal), bukan tab di dalam form: pembahasan, alat ukur, ambang,
// dan cara penilaian ketiganya berbeda, jadi tidak ada sub tab berulang.
//
// TAMPILAN MOBILE: daftar titik ukur memakai kartu bertumpuk di layar sempit
// (bukan tabel 7 kolom yang dipaksa dalam satu baris), dan kembali menjadi
// tabel rapi di layar lebar.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, AlertCircle, CheckCircle2, FlaskConical, Loader2, Plus, Save, Thermometer, Trash2, UserRound } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import { useMCUStore } from '@/lib/store';
import {
  BEBAN_KERJA_LABEL,
  ISBB_AMBANG,
  NAB_GETARAN,
  bebanKerjaDariDenyut,
  hitungIsbb,
  nilaiGetaran,
  nilaiIsbb,
  nilaiKimia,
  type BebanKerjaIsbb,
  type JenisHigiene,
  type NabKimia,
} from '@/lib/higiene-fisika-kimia';
import { Btn, Field, Section, SITES, getNextKodeTitik, grid4, smallInput, tableStyle, tdStyle, thStyle } from './hc-ergo-ui';

interface Titik {
  id: string;
  kodeTitik: string;
  deskripsi: string;
  // ISBB
  tdb: string;
  tgb: string;
  tgbb: string;
  luarRuangan: boolean;
  bebanKerja: BebanKerjaIsbb;
  nadi: string;
  // Getaran
  getaran: string;
  konteks: 'tangan' | 'seluruh_tubuh';
  durasiMenit: string;
  // Kimia
  parameter: string;
  nilai: string;
  satuan: string;
}

const titikBaru = (n: number, defaultParameter = ''): Titik => ({
  id: `h_${Date.now()}_${n}`,
  kodeTitik: `T${n}`,
  deskripsi: '',
  tdb: '', tgb: '', tgbb: '', luarRuangan: false, bebanKerja: 'sedang', nadi: '',
  getaran: '', konteks: 'tangan', durasiMenit: '',
  parameter: defaultParameter, nilai: '', satuan: '',
});

const ALAT_BAWAAN: Record<JenisHigiene, string> = {
  ISBB: 'Heat Stress Meter / WBGT Meter (terkalibrasi)',
  GETARAN: 'Vibration Meter (HAV/WBV, terkalibrasi)',
  KIMIA: 'Gas Detector / Sampling Pump (terkalibrasi)',
};

const JUDUL_FORM: Record<JenisHigiene, { judul: string; sub: string }> = {
  ISBB: {
    judul: 'Pengukuran ISBB / WBGT (Tekanan Panas)',
    sub: 'Isi bola kering, bola basah, dan bola hitam. ISBB dihitung otomatis sesuai rumus lampiran Permenaker 5/2018.',
  },
  GETARAN: {
    judul: 'Pengukuran Getaran (HAV & WBV)',
    sub: 'Catat akselerasi dominan (m/sÂ² RMS) dan durasi paparan. Konteks menentukan NAB yang dipakai.',
  },
  KIMIA: {
    judul: 'Pengukuran Bahan Kimia (NAB)',
    sub: 'Pilih parameter sesuai jenis bahan kimia yang diukur; satuan mengikuti NAB.',
  },
};

export default function InspeksiHigieneFisika({ jenisAwal = 'ISBB' }: { jenisAwal?: JenisHigiene }) {
  const store = useMCUStore();
  const { profile } = useAuth();
  const namaPengukur = profile?.full_name || profile?.username || '';

  const jenis = jenisAwal;
  const [site, setSite] = useState('Head Office');
  const [tanggal, setTanggal] = useState(new Date().toISOString().slice(0, 10));
  const [area, setArea] = useState('');
  const [shift, setShift] = useState('');
  const [alat, setAlat] = useState(ALAT_BAWAAN[jenisAwal]);
  const [nomorKalibrasi, setNomorKalibrasi] = useState('');
  const [tanggalKalibrasi, setTanggalKalibrasi] = useState('');
  const [catatan, setCatatan] = useState('');
  const [menyimpan, setMenyimpan] = useState(false);
  const [pesan, setPesan] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);

  const [nabKimia, setNabKimia] = useState<NabKimia[]>([]);
  const [titikList, setTitikList] = useState<Titik[]>([titikBaru(1)]);

  // Master NAB kimia dari server.
  const muatNab = useCallback(async () => {
    try {
      const r = await authFetch('/api/higiene?template=1') as { nabKimia?: NabKimia[] };
      if (Array.isArray(r.nabKimia) && r.nabKimia.length) setNabKimia(r.nabKimia);
    } catch {
      setNabKimia([]);
    }
  }, []);

  useEffect(() => { void muatNab(); }, [muatNab]);

  const tambahTitik = () => {
    const last = titikList[titikList.length - 1];
    const kode = getNextKodeTitik(last?.kodeTitik, titikList.length + 1);
    setTitikList((prev) => [...prev, { ...titikBaru(prev.length + 1, nabKimia[0]?.parameter ?? ''), kodeTitik: kode }]);
  };

  const hapusTitik = (id: string) => {
    if (titikList.length <= 1) return;
    setTitikList((prev) => prev.filter((t) => t.id !== id));
  };

  const update = (id: string, patch: Partial<Titik>) => {
    setTitikList((prev) => prev.map((t) => {
      if (t.id !== id) return t;
      const next = { ...t, ...patch };
      if (patch.nadi !== undefined) {
        const b = bebanKerjaDariDenyut(Number(String(patch.nadi).replace(',', '.')));
        if (b) next.bebanKerja = b;
      }
      if (patch.parameter !== undefined) {
        const nab = nabKimia.find((n) => n.parameter === patch.parameter);
        next.satuan = nab?.satuan ?? '';
      }
      return next;
    }));
  };

  type EvaluasiTitik = {
    id: string;
    kode: string;
    status: 'memenuhi' | 'tidak-memenuhi' | 'tidak-dinilai';
    nilai: number | null;
    nab: number | null;
    satuan: string;
  };

  const evaluasi: EvaluasiTitik[] = useMemo(() => {
    const num = (v: string) => {
      const n = Number(String(v).replace(',', '.'));
      return Number.isFinite(n) && String(v).trim() !== '' ? n : null;
    };
    return titikList.map((t) => {
      if (jenis === 'ISBB') {
        const isbb = hitungIsbb({
          tdb: num(t.tdb), tgb: num(t.tgb), tg: num(t.tgbb), luarRuangan: t.luarRuangan,
        });
        const h = nilaiIsbb(isbb, t.bebanKerja);
        return { id: t.id, kode: t.kodeTitik, status: h.status, nilai: h.isbb, nab: h.nab, satuan: 'Â°C' };
      }
      if (jenis === 'GETARAN') {
        const h = nilaiGetaran(num(t.getaran), t.konteks);
        return { id: t.id, kode: t.kodeTitik, status: h.status, nilai: h.nilai, nab: h.nab, satuan: h.satuan };
      }
      const nab = nabKimia.find((n) => n.parameter === t.parameter);
      const h = nilaiKimia(t.parameter, num(t.nilai), nab ? [nab] : []);
      return { id: t.id, kode: t.kodeTitik, status: h.status, nilai: h.nilai, nab: h.nab?.max ?? null, satuan: nab?.satuan ?? '' };
    });
  }, [jenis, titikList, nabKimia]);

  const jumlahTidak = evaluasi.filter((e) => e.status === 'tidak-memenuhi').length;
  const jumlahDinilai = evaluasi.filter((e) => e.status !== 'tidak-dinilai').length;

  async function simpan(e: React.FormEvent) {
    e.preventDefault();
    if (!area.trim()) {
      setPesan({ kind: 'err', text: 'Nama area / pekerjaan wajib diisi.' });
      return;
    }
    setMenyimpan(true);
    setPesan(null);
    try {
      await authFetch('/api/higiene', {
        method: 'POST',
        body: JSON.stringify({
          site, area, jenis, tanggal, pengukur: namaPengukur, shift, alat,
          nomorKalibrasi, tanggalKalibrasi: tanggalKalibrasi || null, catatan,
          titik: titikList.map((t) => ({
            kodeTitik: t.kodeTitik,
            deskripsi: t.deskripsi,
            isbb: t.tgb && t.tgbb ? hitungIsbb({
              tdb: Number(t.tdb.replace(',', '.')) || null,
              tgb: Number(t.tgb.replace(',', '.')) || null,
              tg: Number(t.tgbb.replace(',', '.')) || null,
              luarRuangan: t.luarRuangan,
            }) : null,
            tdb: t.tdb, tgb: t.tgb, tgbb: t.tgbb, luarRuangan: t.luarRuangan,
            bebanKerja: t.bebanKerja,
            getaran: t.getaran, konteks: t.konteks, durasiMenit: t.durasiMenit,
            parameter: t.parameter, nilai: t.nilai, satuan: t.satuan,
          })),
        }),
      });
      store.showToast('Pengukuran higiene industri berhasil disimpan', 'success');
      setPesan({ kind: 'ok', text: `Pengukuran ${JUDUL_FORM[jenis].judul} untuk ${area} tersimpan.` });
      setArea('');
      setCatatan('');
      setTitikList([titikBaru(1, jenis === 'KIMIA' ? (nabKimia[0]?.parameter ?? '') : '')]);
    } catch (err) {
      setPesan({ kind: 'err', text: err instanceof Error ? err.message : 'Gagal menyimpan data.' });
    } finally {
      setMenyimpan(false);
    }
  }

  const warnaStatus = (s: string) => (s === 'memenuhi' ? '#0F7B5F' : s === 'tidak-memenuhi' ? '#C02626' : 'var(--muted-foreground)');

  return (
    <div className="admin-scroll-body" style={{ flex: 1, minHeight: 0, overflow: 'auto', width: '100%' }}>
      <div className="admin-form-inner">
        <div style={{ marginBottom: 8 }}>
          <h1 className="admin-form-title">{JUDUL_FORM[jenis].judul}</h1>
          <p className="admin-form-subtitle">{JUDUL_FORM[jenis].sub}</p>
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
          <Section title="Informasi Sesi &amp; Pengukur">
            <div style={grid4}>
              <Field label="Job Site">
                <select className="admin-input" style={smallInput} value={site} onChange={(e) => setSite(e.target.value)}>
                  {SITES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </Field>
              <Field label="Tanggal Pengukuran">
                <input type="date" required className="admin-input" style={smallInput} value={tanggal} onChange={(e) => setTanggal(e.target.value)} />
              </Field>
              <Field label="Area / Jenis Pekerjaan">
                <input required className="admin-input" style={smallInput} value={area} onChange={(e) => setArea(e.target.value)} placeholder="mis. Workshop Las / Hauling Road" />
              </Field>
              <Field label="Shift / Waktu Kerja">
                <select className="admin-input" style={smallInput} value={shift} onChange={(e) => setShift(e.target.value)}>
                  <option value="">- Tidak dicatat -</option>
                  <option value="PAGI">Pagi</option>
                  <option value="SIANG">Siang</option>
                  <option value="MALAM">Malam</option>
                </select>
              </Field>
            </div>
            <div style={{ ...grid4, marginTop: 10 }}>
              <Field label="Petugas Pengukur" hint="(Otomatis Login)">
                <div style={{ ...smallInput, display: 'flex', alignItems: 'center', gap: 6, background: 'var(--muted)', color: 'var(--muted-foreground)' }}>
                  <UserRound size={13} />
                  <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', fontWeight: 600 }}>{namaPengukur || '-'}</span>
                </div>
              </Field>
              <Field label="Alat Ukur">
                <input className="admin-input" style={smallInput} value={alat} onChange={(e) => setAlat(e.target.value)} placeholder="Merk & tipe alat" />
              </Field>
              <Field label="No. Sertifikat Kalibrasi">
                <input className="admin-input" style={smallInput} value={nomorKalibrasi} onChange={(e) => setNomorKalibrasi(e.target.value)} placeholder="mis. KAL/2026/0123" />
              </Field>
              <Field label="Masa Berlaku Kalibrasi">
                <input type="date" className="admin-input" style={smallInput} value={tanggalKalibrasi} onChange={(e) => setTanggalKalibrasi(e.target.value)} />
              </Field>
            </div>
          </Section>

          {jenis === 'ISBB' && (
            <div style={{ marginBottom: 12, padding: '9px 13px', borderRadius: 8, background: 'var(--muted)', fontSize: 11, display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(160px, 1fr))', gap: 8 }}>
              {(Object.keys(ISBB_AMBANG) as BebanKerjaIsbb[]).map((b) => (
                <div key={b}><b style={{ color: 'var(--brand-primary, #ff4d00)' }}>ISBB {BEBAN_KERJA_LABEL[b].split(' (')[0]}:</b> â‰¤ {ISBB_AMBANG[b]} Â°C</div>
              ))}
            </div>
          )}
          {jenis === 'GETARAN' && (
            <div style={{ marginBottom: 12, padding: '9px 13px', borderRadius: 8, background: 'var(--muted)', fontSize: 11, display: 'flex', flexWrap: 'wrap', gap: 16 }}>
              <div><b style={{ color: 'var(--brand-primary, #ff4d00)' }}>HAV:</b> â‰¤ {NAB_GETARAN.tangan.max} {NAB_GETARAN.tangan.satuan} ({NAB_GETARAN.tangan.durasi})</div>
              <div><b style={{ color: 'var(--brand-primary, #ff4d00)' }}>WBV:</b> â‰¤ {NAB_GETARAN.seluruh_tubuh.max} {NAB_GETARAN.seluruh_tubuh.satuan} ({NAB_GETARAN.seluruh_tubuh.durasi})</div>
            </div>
          )}

          <Section
            title={
              jenis === 'KIMIA'
                ? 'Titik & Hasil Kadar Bahan Kimia'
                : jenis === 'ISBB' ? 'Titik Ukur Tekanan Panas (ISBB/WBGT)' : 'Titik Ukur Getaran'
            }
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
              <span style={{ fontSize: 11.5, color: 'var(--muted-foreground)', flex: '1 1 240px' }}>
                {jenis === 'ISBB'
                  ? 'Isi TDB (bola kering), TGB (bola basah) & TG (bola hitam). ISBB dihitung otomatis sesuai rumus lampiran.'
                  : jenis === 'GETARAN'
                    ? 'Catat akselerasi dominan (m/sÂ² RMS) dan durasi paparan. Konteks menentukan NAB yang dipakai.'
                    : 'Pilih parameter sesuai jenis bahan kimia yang diukur; satuan mengikuti NAB.'}
              </span>
              <Btn type="button" onClick={tambahTitik} style={{ height: 28, fontSize: 11 }}><Plus size={12} /> Tambah Titik</Btn>
            </div>

            {/* â”€â”€ DESKTOP: TABEL â”€â”€ */}
            <div className="hidden md:block" style={{ overflowX: 'auto' }}>
              <table style={tableStyle}>
                <thead>
                  <tr>
                    <th style={{ ...thStyle, width: '12%' }}>Kode</th>
                    <th style={{ ...thStyle, width: '18%' }}>Lokasi Titik</th>
                    {jenis === 'ISBB' && <>
                      <th style={thStyle}>TDB (Â°C)</th>
                      <th style={thStyle}>TGB (Â°C)</th>
                      <th style={thStyle}>TG (Â°C)</th>
                      <th style={thStyle}>Beban Kerja</th>
                      <th style={thStyle}>ISBB (Â°C)</th>
                    </>}
                    {jenis === 'GETARAN' && <>
                      <th style={thStyle}>Getaran (m/sÂ²)</th>
                      <th style={thStyle}>Konteks</th>
                      <th style={thStyle}>Durasi (menit)</th>
                    </>}
                    {jenis === 'KIMIA' && <>
                      <th style={thStyle}>Parameter</th>
                      <th style={thStyle}>Kadar</th>
                      <th style={thStyle}>Satuan</th>
                    </>}
                    <th style={{ ...thStyle, width: '4%', textAlign: 'center' }}>Hapus</th>
                  </tr>
                </thead>
                <tbody>
                  {titikList.map((t) => {
                    const ev = evaluasi.find((x) => x.id === t.id);
                    return (
                      <tr key={t.id}>
                        <td style={tdStyle}><input className="admin-input" style={{ ...smallInput, height: 28, fontWeight: 700 }} value={t.kodeTitik} onChange={(e) => update(t.id, { kodeTitik: e.target.value })} /></td>
                        <td style={tdStyle}><input className="admin-input" style={{ ...smallInput, height: 28 }} value={t.deskripsi} onChange={(e) => update(t.id, { deskripsi: e.target.value })} placeholder="mis. Depan tungku" /></td>
                        {jenis === 'ISBB' && <>
                          <td style={tdStyle}><input type="number" step="any" className="admin-input" style={{ ...smallInput, height: 28 }} value={t.tdb} onChange={(e) => update(t.id, { tdb: e.target.value })} placeholder="31" /></td>
                          <td style={tdStyle}><input type="number" step="any" className="admin-input" style={{ ...smallInput, height: 28 }} value={t.tgb} onChange={(e) => update(t.id, { tgb: e.target.value })} placeholder="27" /></td>
                          <td style={tdStyle}><input type="number" step="any" className="admin-input" style={{ ...smallInput, height: 28 }} value={t.tgbb} onChange={(e) => update(t.id, { tgbb: e.target.value })} placeholder="34" /></td>
                          <td style={tdStyle}>
                            <select className="admin-input" style={{ ...smallInput, height: 28 }} value={t.bebanKerja} onChange={(e) => update(t.id, { bebanKerja: e.target.value as BebanKerjaIsbb })}>
                              {(Object.keys(BEBAN_KERJA_LABEL) as BebanKerjaIsbb[]).map((b) => <option key={b} value={b}>{BEBAN_KERJA_LABEL[b]}</option>)}
                            </select>
                          </td>
                          <td style={{ ...tdStyle, fontWeight: 800, color: warnaStatus(ev?.status ?? '') }}>
                            {ev?.nilai ?? '-'}
                            <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--muted-foreground)' }}>NAB {ev?.nab ?? '-'} Â°C</div>
                          </td>
                        </>}
                        {jenis === 'GETARAN' && <>
                          <td style={tdStyle}><input type="number" step="any" className="admin-input" style={{ ...smallInput, height: 28 }} value={t.getaran} onChange={(e) => update(t.id, { getaran: e.target.value })} placeholder="4.8" /></td>
                          <td style={tdStyle}>
                            <select className="admin-input" style={{ ...smallInput, height: 28 }} value={t.konteks} onChange={(e) => update(t.id, { konteks: e.target.value as 'tangan' | 'seluruh_tubuh' })}>
                              <option value="tangan">Tangan-lengan (HAV)</option>
                              <option value="seluruh_tubuh">Seluruh tubuh (WBV)</option>
                            </select>
                          </td>
                          <td style={tdStyle}><input type="number" className="admin-input" style={{ ...smallInput, height: 28 }} value={t.durasiMenit} onChange={(e) => update(t.id, { durasiMenit: e.target.value })} placeholder="240" /></td>
                        </>}
                        {jenis === 'KIMIA' && <>
                          <td style={tdStyle}>
                            <select className="admin-input" style={{ ...smallInput, height: 28 }} value={t.parameter} onChange={(e) => update(t.id, { parameter: e.target.value })}>
                              {nabKimia.map((n) => <option key={n.id} value={n.parameter}>{n.label}</option>)}
                            </select>
                          </td>
                          <td style={tdStyle}><input type="number" step="any" className="admin-input" style={{ ...smallInput, height: 28 }} value={t.nilai} onChange={(e) => update(t.id, { nilai: e.target.value })} placeholder="0.04" /></td>
                          <td style={{ ...tdStyle, color: warnaStatus(ev?.status ?? ''), fontWeight: 700 }}>
                            {t.satuan || '-'}
                            {ev?.nab != null && <div style={{ fontSize: 9.5, fontWeight: 600, color: 'var(--muted-foreground)' }}>NAB â‰¤ {ev.nab} {t.satuan}</div>}
                          </td>
                        </>}
                        <td style={{ ...tdStyle, textAlign: 'center' }}>
                          <button type="button" onClick={() => hapusTitik(t.id)} disabled={titikList.length <= 1}
                            style={{ background: 'none', border: 'none', color: titikList.length <= 1 ? 'var(--muted)' : '#FF2D2D', cursor: titikList.length <= 1 ? 'not-allowed' : 'pointer', padding: 4 }}
                            title="Hapus titik">
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* â”€â”€ MOBILE: KARTU BERTUMPUK â”€â”€
                Tabel 7 kolom tidak mungkin terbaca di layar sempit; setiap titik
                menjadi kartu dengan label di atas field-nya. */}
            <div className="md:hidden" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {titikList.map((t, idx) => {
                const ev = evaluasi.find((x) => x.id === t.id);
                return (
                  <div key={t.id} style={{ border: '1px solid var(--border)', borderRadius: 9, padding: 10, background: 'var(--background)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                      <span style={{ fontSize: 11, fontWeight: 800 }}>Titik {idx + 1}</span>
                      <button type="button" onClick={() => hapusTitik(t.id)} disabled={titikList.length <= 1}
                        style={{ background: 'none', border: 'none', color: titikList.length <= 1 ? 'var(--muted)' : '#FF2D2D', padding: 2, cursor: titikList.length <= 1 ? 'not-allowed' : 'pointer' }}>
                        <Trash2 size={14} />
                      </button>
                    </div>
                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
                      <Field label="Kode">
                        <input className="admin-input" style={smallInput} value={t.kodeTitik} onChange={(e) => update(t.id, { kodeTitik: e.target.value })} />
                      </Field>
                      <Field label="Lokasi">
                        <input className="admin-input" style={smallInput} value={t.deskripsi} onChange={(e) => update(t.id, { deskripsi: e.target.value })} placeholder="Depan tungku" />
                      </Field>
                      {jenis === 'ISBB' && <>
                        <Field label="TDB (Â°C)"><input type="number" step="any" className="admin-input" style={smallInput} value={t.tdb} onChange={(e) => update(t.id, { tdb: e.target.value })} /></Field>
                        <Field label="TGB (Â°C)"><input type="number" step="any" className="admin-input" style={smallInput} value={t.tgb} onChange={(e) => update(t.id, { tgb: e.target.value })} /></Field>
                        <Field label="TG (Â°C)"><input type="number" step="any" className="admin-input" style={smallInput} value={t.tgbb} onChange={(e) => update(t.id, { tgbb: e.target.value })} /></Field>
                        <Field label="Beban Kerja">
                          <select className="admin-input" style={smallInput} value={t.bebanKerja} onChange={(e) => update(t.id, { bebanKerja: e.target.value as BebanKerjaIsbb })}>
                            {(Object.keys(BEBAN_KERJA_LABEL) as BebanKerjaIsbb[]).map((b) => <option key={b} value={b}>{BEBAN_KERJA_LABEL[b].split(' (')[0]}</option>)}
                          </select>
                        </Field>
                      </>}
                      {jenis === 'GETARAN' && <>
                        <Field label="Getaran (m/sÂ²)"><input type="number" step="any" className="admin-input" style={smallInput} value={t.getaran} onChange={(e) => update(t.id, { getaran: e.target.value })} /></Field>
                        <Field label="Konteks">
                          <select className="admin-input" style={smallInput} value={t.konteks} onChange={(e) => update(t.id, { konteks: e.target.value as 'tangan' | 'seluruh_tubuh' })}>
                            <option value="tangan">HAV</option>
                            <option value="seluruh_tubuh">WBV</option>
                          </select>
                        </Field>
                        <Field label="Durasi (menit)"><input type="number" className="admin-input" style={smallInput} value={t.durasiMenit} onChange={(e) => update(t.id, { durasiMenit: e.target.value })} /></Field>
                      </>}
                      {jenis === 'KIMIA' && <>
                        <Field label="Parameter">
                          <select className="admin-input" style={smallInput} value={t.parameter} onChange={(e) => update(t.id, { parameter: e.target.value })}>
                            {nabKimia.map((n) => <option key={n.id} value={n.parameter}>{n.label}</option>)}
                          </select>
                        </Field>
                        <Field label={`Kadar (${t.satuan || '-'})`}>
                          <input type="number" step="any" className="admin-input" style={smallInput} value={t.nilai} onChange={(e) => update(t.id, { nilai: e.target.value })} />
                        </Field>
                      </>}
                    </div>
                    <div style={{ marginTop: 8, paddingTop: 6, borderTop: '1px dashed var(--border)', fontSize: 10.5, fontWeight: 700, color: warnaStatus(ev?.status ?? '') }}>
                      {ev?.status === 'tidak-dinilai' ? 'Belum dapat dinilai' : (
                        <>Hasil {ev?.nilai ?? '-'} {ev?.satuan} Â· NAB {ev?.nab != null ? `â‰¤ ${ev.nab}` : '-'} {ev?.satuan} Â· {ev?.status === 'memenuhi' ? 'Memenuhi' : 'Tidak memenuhi'}</>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>

            <div style={{
              marginTop: 12, padding: '9px 13px', borderRadius: 8,
              border: `1px solid ${jumlahTidak > 0 ? '#C02626' : '#0F7B5F'}`,
              background: jumlahTidak > 0 ? 'rgba(192,38,38,0.06)' : 'rgba(15,123,95,0.06)',
              display: 'flex', alignItems: 'center', gap: 6, fontSize: 11.5, fontWeight: 700,
              color: jumlahTidak > 0 ? '#C02626' : '#0F7B5F',
            }}>
              {jumlahTidak > 0 ? <AlertCircle size={14} aria-hidden="true" /> : <CheckCircle2 size={14} aria-hidden="true" />}
              {jumlahDinilai === 0
                ? 'Belum ada titik yang dapat dinilai. Lengkapi data ukur.'
                : jumlahTidak > 0
                  ? `${jumlahTidak} dari ${jumlahDinilai} titik melebihi/tidak memenuhi NAB.`
                  : `Seluruh ${jumlahDinilai} titik memenuhi NAB.`}
            </div>

            <Field label="Catatan" style={{ marginTop: 10 }}>
              <input className="admin-input" style={smallInput} value={catatan} onChange={(e) => setCatatan(e.target.value)} placeholder="Kondisi kerja, pengendalian yang sudah dilakukan, dsb." />
            </Field>
          </Section>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10, margin: '16px 0 24px' }}>
            <Btn kind="primary" size="md" type="submit" disabled={menyimpan}>
              {menyimpan ? <Loader2 size={14} className="animate-spin" /> : <Save size={14} />} Simpan Pengukuran
            </Btn>
          </div>
        </form>
      </div>
    </div>
  );
}
