'use client';

// Dashboard > Higiene Industri > Infografis Teknis per Faktor
//   • ISBB / WBGT   — tekanan panas (Permenaker 5/2018 Lampiran I)
//   • Getaran       — HAV & WBV     (Permenaker 5/2018 Lampiran I)
//   • Bahan Kimia   — NAB per zat   (Permenaker 5/2018 Lampiran II)
//
// Fokus pada besaran teknis hasil pengukuran (nilai aktual, deviasi/rasio
// terhadap NAB, kategori beban kerja, pemisahan HAV vs WBV, dan daftar titik
// kritis) agar siap digunakan untuk pelaporan kepada manajemen/atasan.

import { useCallback, useEffect, useMemo, useState } from 'react';
import { Activity, FlaskConical, RefreshCw, Thermometer } from 'lucide-react';

import { authFetch } from '@/lib/api-client';
import { MCUChart } from '@/components/dashboard/MCUDashboardShared';
import PageLoading from '@/components/ui/page-loading';

type JenisDasbor = 'ISBB' | 'GETARAN' | 'KIMIA';
type ZonaPaparan = 'aman' | 'waspada' | 'kritis';

interface NabObjek {
  parameter?: string;
  label?: string;
  min?: number | null;
  max?: number | null;
  satuan?: string;
}

interface TitikHasil {
  kode: string;
  hasil: {
    status: 'memenuhi' | 'tidak-memenuhi' | 'tidak-dinilai';
    isbb?: number | null;
    bebanKerja?: 'ringan' | 'sedang' | 'berat' | 'sangat_berat' | null;
    selisih?: number | null;
    nilai?: number | null;
    konteks?: 'tangan' | 'seluruh_tubuh';
    satuan?: string;
    nab?: number | NabObjek | null;
    parameter?: string;
  };
}

interface Sesi {
  id: string;
  site: string;
  area: string;
  tanggal: string;
  shift: string | null;
  hasilTitik: TitikHasil[];
  tidakMemenuhi: number;
  dinilaiCount: number;
}

interface Data {
  tabelSiap: boolean;
  catatan?: string;
  data?: Sesi[];
}

interface TitikKritis {
  area: string;
  kode: string;
  tanggal: string;
  subLabel: string;
  nilaiTampil: string;
  nabTampil: string;
  indikatorTampil: string;
  skorUrut: number;
  zona: ZonaPaparan;
  status: TitikHasil['hasil']['status'];
}

interface EvaluasiOtomatis {
  area: string;
  kode: string;
  subLabel: string;
  tglAwal: string;
  tglAkhir: string;
  awalTampil: string;
  akhirTampil: string;
  deltaTampil: string;
  statusEvaluasi: 'efektif' | 'belum_efektif' | 'terjaga';
}

const META: Record<JenisDasbor, {
  label: string;
  icon: typeof Thermometer;
  acuan: string;
}> = {
  ISBB: {
    label: 'ISBB / WBGT — Tekanan Panas',
    icon: Thermometer,
    acuan: 'Permenaker 5/2018 Lampiran I',
  },
  GETARAN: {
    label: 'Getaran Tangan-Lengan & Seluruh Tubuh',
    icon: Activity,
    acuan: 'Permenaker 5/2018 Lampiran I',
  },
  KIMIA: {
    label: 'Bahan Kimia Berbahaya',
    icon: FlaskConical,
    acuan: 'Permenaker 5/2018 Lampiran II',
  },
};

const LABEL_BEBAN: Record<string, string> = {
  ringan: 'Ringan (30°C)',
  sedang: 'Sedang (27°C)',
  berat: 'Berat (26°C)',
  sangat_berat: 'Sangat Berat (25°C)',
};

const LABEL_BEBAN_SINGKAT: Record<string, string> = {
  ringan: 'Ringan',
  sedang: 'Sedang',
  berat: 'Berat',
  sangat_berat: 'Sangat Berat',
};

const WARNA_ZONA: Record<ZonaPaparan, string> = {
  aman: '#00B894',
  waspada: '#FF7A00',
  kritis: '#FF2D2D',
};

function ambilNabAngka(nab: TitikHasil['hasil']['nab']): number | null {
  if (typeof nab === 'number') return Number.isFinite(nab) ? nab : null;
  if (nab && typeof nab === 'object' && nab.max != null) {
    const n = Number(nab.max);
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function ambilSatuanKimia(nab: TitikHasil['hasil']['nab']): string {
  if (nab && typeof nab === 'object' && nab.satuan) return nab.satuan;
  return '';
}

function ambilLabelKimia(hasil: TitikHasil['hasil']): string {
  if (hasil.nab && typeof hasil.nab === 'object' && hasil.nab.label) {
    return `${hasil.parameter ?? ''} (${hasil.nab.label})`.trim();
  }
  return (hasil.parameter || '-').toUpperCase();
}

function klasifikasiZona(
  jenis: JenisDasbor,
  h: TitikHasil['hasil'],
): { zona: ZonaPaparan; rasioNab: number | null } {
  const nab = ambilNabAngka(h.nab);
  if (jenis === 'ISBB') {
    const selisih = typeof h.selisih === 'number'
      ? h.selisih
      : (typeof h.isbb === 'number' && nab != null ? Number((h.isbb - nab).toFixed(1)) : null);
    const rasio = typeof h.isbb === 'number' && nab && nab > 0 ? (h.isbb / nab) * 100 : null;
    if (h.status === 'tidak-memenuhi' || (selisih != null && selisih > 0)) {
      return { zona: 'kritis', rasioNab: rasio };
    }
    if (selisih != null && selisih >= -1.0) {
      return { zona: 'waspada', rasioNab: rasio };
    }
    return { zona: 'aman', rasioNab: rasio };
  }

  const nilai = typeof h.nilai === 'number' ? h.nilai : null;
  const rasio = nilai != null && nab && nab > 0 ? (nilai / nab) * 100 : null;
  if (h.status === 'tidak-memenuhi' || (rasio != null && rasio > 100)) {
    return { zona: 'kritis', rasioNab: rasio };
  }
  if (rasio != null && rasio >= 50) {
    return { zona: 'waspada', rasioNab: rasio };
  }
  return { zona: 'aman', rasioNab: rasio };
}

function formatAngka(n: number, desimal = 1): string {
  return Number.isInteger(n) ? String(n) : n.toFixed(desimal);
}

export default function HigieneFisikaKimiaDashboard({ jenisAwal = 'ISBB' }: { jenisAwal?: JenisDasbor }) {
  const meta = META[jenisAwal];
  const [data, setData] = useState<Data | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [tabTabel, setTabTabel] = useState<'kritis' | 'evaluasi'>('kritis');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const r = await authFetch(`/api/higiene?jenis=${jenisAwal}`) as unknown as Data;
      setData(r);
    } catch (e) {
      setError(e instanceof Error ? e.message : `Gagal memuat data ${meta.label}`);
    } finally {
      setLoading(false);
    }
  }, [jenisAwal, meta.label]);

  useEffect(() => { void load(); }, [load]);

  const sesi = useMemo(() => data?.data ?? [], [data]);
  const tahunIni = new Date().getFullYear();

  const analisis = useMemo(() => {
    const semuaTitik = sesi.flatMap((s) =>
      s.hasilTitik.map((t) => ({ s, t })),
    );
    const dinilai = semuaTitik.filter(({ t }) => t.hasil.status !== 'tidak-dinilai');
    const memenuhi = semuaTitik.filter(({ t }) => t.hasil.status === 'memenuhi').length;
    const tidak = semuaTitik.filter(({ t }) => t.hasil.status === 'tidak-memenuhi').length;
    const belum = semuaTitik.length - dinilai.length;

    // Zona paparan untuk seluruh titik yang sudah dinilai
    const zonaCount = { aman: 0, waspada: 0, kritis: 0 };
    for (const { t } of dinilai) {
      const { zona } = klasifikasiZona(jenisAwal, t.hasil);
      zonaCount[zona] += 1;
    }

    // Cakupan area tahun berjalan (ringkas untuk top bar)
    const areaTahunIni = new Set<string>();
    const semuaArea = new Set<string>();
    for (const s of sesi) {
      const area = String(s.area ?? '').trim();
      if (!area) continue;
      semuaArea.add(area);
      if (String(s.tanggal ?? '').slice(0, 4) === String(tahunIni)) areaTahunIni.add(area);
    }

    // --- Agregat teknis spesifik per faktor ---
    // 1. ISBB: Puncak per area (°C) & Rata-rata per beban kerja (°C)
    const isbbPerArea = new Map<string, { area: string; maks: number; zona: ZonaPaparan }>();
    const isbbPerBeban = new Map<string, { key: string; label: string; sum: number; count: number; tidak: number }>();
    let isbbMaks: number | null = null;
    let isbbSum = 0;
    let isbbCount = 0;
    let deviasiMaks: number | null = null;

    // 2. GETARAN: HAV & WBV terpisah per area (m/s²)
    const havPerArea = new Map<string, { area: string; maks: number; zona: ZonaPaparan }>();
    const wbvPerArea = new Map<string, { area: string; maks: number; zona: ZonaPaparan }>();
    let havMaks: number | null = null;
    let wbvMaks: number | null = null;

    // 3. KIMIA: Rasio % NAB per parameter & per area
    const kimiaPerParam = new Map<string, { label: string; maksRasio: number; zona: ZonaPaparan }>();
    const kimiaPerArea = new Map<string, { area: string; maksRasio: number; zona: ZonaPaparan }>();
    let rasioKimiaMaks: number | null = null;
    const zatMelebihi = new Set<string>();

    // Daftar titik kritis untuk tabel manajemen
    const daftarKritis: TitikKritis[] = [];

    for (const { s, t } of semuaTitik) {
      const area = String(s.area ?? '').trim() || '-';
      const h = t.hasil;
      const { zona, rasioNab } = klasifikasiZona(jenisAwal, h);

      if (jenisAwal === 'ISBB') {
        const val = typeof h.isbb === 'number' ? h.isbb : null;
        const nab = ambilNabAngka(h.nab);
        const selisih = typeof h.selisih === 'number'
          ? h.selisih
          : (val != null && nab != null ? Number((val - nab).toFixed(1)) : null);

        if (val != null) {
          isbbSum += val;
          isbbCount += 1;
          if (isbbMaks == null || val > isbbMaks) isbbMaks = val;

          const curArea = isbbPerArea.get(area);
          if (!curArea || val > curArea.maks) {
            isbbPerArea.set(area, { area, maks: val, zona });
          }

          if (h.bebanKerja) {
            const bk = h.bebanKerja;
            const curB = isbbPerBeban.get(bk) ?? {
              key: bk,
              label: LABEL_BEBAN[bk] ?? bk,
              sum: 0,
              count: 0,
              tidak: 0,
            };
            curB.sum += val;
            curB.count += 1;
            if (h.status === 'tidak-memenuhi') curB.tidak += 1;
            isbbPerBeban.set(bk, curB);
          }

          if (selisih != null && (deviasiMaks == null || selisih > deviasiMaks)) {
            deviasiMaks = selisih;
          }

          daftarKritis.push({
            area,
            kode: t.kode || '-',
            tanggal: String(s.tanggal ?? '').slice(0, 10),
            subLabel: h.bebanKerja ? (LABEL_BEBAN_SINGKAT[h.bebanKerja] ?? h.bebanKerja) : 'Belum diisi',
            nilaiTampil: `${val.toFixed(1)} °C`,
            nabTampil: nab != null ? `${nab.toFixed(1)} °C` : '-',
            indikatorTampil: selisih != null ? `${selisih > 0 ? '+' : ''}${selisih.toFixed(1)} °C` : '-',
            skorUrut: selisih != null ? selisih + 100 : val,
            zona,
            status: h.status,
          });
        }
      } else if (jenisAwal === 'GETARAN') {
        const val = typeof h.nilai === 'number' ? h.nilai : null;
        const nab = ambilNabAngka(h.nab);
        const isWbv = h.konteks === 'seluruh_tubuh';

        if (val != null) {
          if (isWbv) {
            if (wbvMaks == null || val > wbvMaks) wbvMaks = val;
            const cur = wbvPerArea.get(area);
            if (!cur || val > cur.maks) wbvPerArea.set(area, { area, maks: val, zona });
          } else {
            if (havMaks == null || val > havMaks) havMaks = val;
            const cur = havPerArea.get(area);
            if (!cur || val > cur.maks) havPerArea.set(area, { area, maks: val, zona });
          }

          daftarKritis.push({
            area,
            kode: t.kode || '-',
            tanggal: String(s.tanggal ?? '').slice(0, 10),
            subLabel: isWbv ? 'WBV (Seluruh Tubuh)' : 'HAV (Tangan-Lengan)',
            nilaiTampil: `${formatAngka(val, 2)} m/s²`,
            nabTampil: nab != null ? `${formatAngka(nab, 1)} m/s²` : '-',
            indikatorTampil: rasioNab != null ? `${Math.round(rasioNab)}%` : '-',
            skorUrut: rasioNab ?? val,
            zona,
            status: h.status,
          });
        }
      } else {
        const val = typeof h.nilai === 'number' ? h.nilai : null;
        const nab = ambilNabAngka(h.nab);
        const satuan = ambilSatuanKimia(h.nab);
        const paramKey = (h.parameter || 'Zat').toUpperCase();

        if (h.status === 'tidak-memenuhi') zatMelebihi.add(paramKey);

        if (val != null) {
          const rasio = rasioNab != null ? Number(rasioNab.toFixed(1)) : null;
          if (rasio != null) {
            if (rasioKimiaMaks == null || rasio > rasioKimiaMaks) rasioKimiaMaks = rasio;

            const curP = kimiaPerParam.get(paramKey);
            if (!curP || rasio > curP.maksRasio) {
              kimiaPerParam.set(paramKey, { label: paramKey, maksRasio: rasio, zona });
            }
            const curA = kimiaPerArea.get(area);
            if (!curA || rasio > curA.maksRasio) {
              kimiaPerArea.set(area, { area, maksRasio: rasio, zona });
            }
          }

          daftarKritis.push({
            area,
            kode: t.kode || '-',
            tanggal: String(s.tanggal ?? '').slice(0, 10),
            subLabel: ambilLabelKimia(h),
            nilaiTampil: `${formatAngka(val, 2)}${satuan ? ` ${satuan}` : ''}`,
            nabTampil: nab != null ? `${formatAngka(nab, 2)}${satuan ? ` ${satuan}` : ''}` : '-',
            indikatorTampil: rasio != null ? `${Math.round(rasio)}%` : '-',
            skorUrut: rasio ?? val,
            zona,
            status: h.status,
          });
        }
      }
    }

    const urutanBeban = ['ringan', 'sedang', 'berat', 'sangat_berat'];
    const isbbBebanRows = urutanBeban
      .map((k) => isbbPerBeban.get(k))
      .filter((x): x is NonNullable<typeof x> => Boolean(x))
      .map((x) => {
        const avg = Number((x.sum / x.count).toFixed(1));
        return {
          label: x.label,
          avg,
          warna: x.tidak > 0 ? '#FF2D2D' : '#00B894',
        };
      });

    // Evaluasi otomatis Awal vs Ulang untuk titik yang sama (site + area + kode [+ parameter/konteks])
    const riwayatTitik = new Map<string, {
      area: string;
      kode: string;
      subLabel: string;
      satuan: string;
      desimal: number;
      tanggal: string;
      val: number;
      status: TitikHasil['hasil']['status'];
    }[]>();

    for (const { s, t } of semuaTitik) {
      const h = t.hasil;
      const val = jenisAwal === 'ISBB'
        ? (typeof h.isbb === 'number' ? h.isbb : null)
        : (typeof h.nilai === 'number' ? h.nilai : null);
      if (val == null) continue;

      const area = String(s.area ?? '').trim() || '-';
      const kode = t.kode || '-';
      const tanggal = String(s.tanggal ?? '').slice(0, 10);
      const ekstra = jenisAwal === 'KIMIA'
        ? (h.parameter || '').toUpperCase()
        : jenisAwal === 'GETARAN'
          ? (h.konteks === 'seluruh_tubuh' ? 'WBV' : 'HAV')
          : '';
      const key = `${s.site}::${area}::${kode}::${ekstra}`;
      const subLabel = jenisAwal === 'ISBB'
        ? (h.bebanKerja ? (LABEL_BEBAN_SINGKAT[h.bebanKerja] ?? h.bebanKerja) : '-')
        : jenisAwal === 'GETARAN'
          ? (h.konteks === 'seluruh_tubuh' ? 'WBV' : 'HAV')
          : ambilLabelKimia(h);
      const satuan = jenisAwal === 'ISBB'
        ? '°C'
        : jenisAwal === 'GETARAN'
          ? 'm/s²'
          : ambilSatuanKimia(h.nab);
      const desimal = jenisAwal === 'ISBB' ? 1 : 2;

      const arr = riwayatTitik.get(key) ?? [];
      arr.push({ area, kode, subLabel, satuan, desimal, tanggal, val, status: h.status });
      riwayatTitik.set(key, arr);
    }

    const evaluasiOtomatis: EvaluasiOtomatis[] = [];
    for (const arr of riwayatTitik.values()) {
      if (arr.length < 2) continue;
      arr.sort((a, b) => a.tanggal.localeCompare(b.tanggal));
      const prev = arr[arr.length - 2];
      const latest = arr[arr.length - 1];
      const delta = Number((latest.val - prev.val).toFixed(latest.desimal));
      const statusEvaluasi: EvaluasiOtomatis['statusEvaluasi'] =
        latest.status === 'tidak-memenuhi'
          ? 'belum_efektif'
          : (delta < 0 || prev.status === 'tidak-memenuhi')
            ? 'efektif'
            : 'terjaga';
      const unit = latest.satuan ? ` ${latest.satuan}` : '';
      evaluasiOtomatis.push({
        area: latest.area,
        kode: latest.kode,
        subLabel: latest.subLabel,
        tglAwal: prev.tanggal,
        tglAkhir: latest.tanggal,
        awalTampil: `${formatAngka(prev.val, prev.desimal)}${unit}`,
        akhirTampil: `${formatAngka(latest.val, latest.desimal)}${unit}`,
        deltaTampil: `${delta > 0 ? '+' : ''}${formatAngka(delta, latest.desimal)}${unit}`,
        statusEvaluasi,
      });
    }
    const prioritasEv: Record<EvaluasiOtomatis['statusEvaluasi'], number> = {
      belum_efektif: 0,
      efektif: 1,
      terjaga: 2,
    };
    evaluasiOtomatis.sort((a, b) => prioritasEv[a.statusEvaluasi] - prioritasEv[b.statusEvaluasi]);

    return {
      sesiCount: sesi.length,
      totalTitik: semuaTitik.length,
      dinilaiCount: dinilai.length,
      memenuhi,
      tidak,
      belum,
      persen: dinilai.length ? Math.round((memenuhi / dinilai.length) * 100) : 0,
      zonaCount,
      cakupanTerukur: areaTahunIni.size,
      cakupanTotal: semuaArea.size,
      // ISBB
      isbbMaks,
      isbbRata: isbbCount ? Number((isbbSum / isbbCount).toFixed(1)) : null,
      deviasiMaks,
      isbbAreaRows: [...isbbPerArea.values()].sort((a, b) => b.maks - a.maks).slice(0, 8),
      isbbBebanRows,
      // GETARAN
      havMaks,
      wbvMaks,
      havAreaRows: [...havPerArea.values()].sort((a, b) => b.maks - a.maks).slice(0, 8),
      wbvAreaRows: [...wbvPerArea.values()].sort((a, b) => b.maks - a.maks).slice(0, 8),
      // KIMIA
      rasioKimiaMaks,
      zatMelebihiCount: zatMelebihi.size,
      kimiaParamRows: [...kimiaPerParam.values()].sort((a, b) => b.maksRasio - a.maksRasio).slice(0, 8),
      kimiaAreaRows: [...kimiaPerArea.values()].sort((a, b) => b.maksRasio - a.maksRasio).slice(0, 8),
      // Tabel ringkas titik tertinggi / kritis & evaluasi ulang otomatis
      titikKritis: daftarKritis.sort((a, b) => b.skorUrut - a.skorUrut).slice(0, 10),
      evaluasiOtomatis,
      efektifCount: evaluasiOtomatis.filter((e) => e.statusEvaluasi === 'efektif').length,
      belumEfektifCount: evaluasiOtomatis.filter((e) => e.statusEvaluasi === 'belum_efektif').length,
    };
  }, [sesi, jenisAwal, tahunIni]);

  if (loading && !data) return <PageLoading label={`Memuat ${meta.label}`} />;

  if (!data) {
    return (
      <div className="dashboard mcu-live-dashboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(255,45,45,0.08)', color: '#b3261e', fontSize: 12 }}>
          {error || 'Data higiene industri tidak tersedia.'}
        </div>
      </div>
    );
  }

  if (!data.tabelSiap) {
    return (
      <div className="dashboard mcu-live-dashboard" style={{ alignItems: 'center', justifyContent: 'center' }}>
        <div style={{ padding: '10px 14px', borderRadius: 8, background: 'rgba(255,196,0,0.10)', border: '1px solid rgba(255,196,0,0.4)', color: '#9a6b00', fontSize: 12 }}>
          Data pengukuran belum tersedia.
        </div>
      </div>
    );
  }

  const adaData = analisis.totalTitik > 0;
  const Icon = meta.icon;

  return (
    <div className="dashboard mcu-live-dashboard" style={{ gap: 8 }}>
      {/* Top Bar: Ringkasan Teknis & Kepatuhan */}
      <div className="mcu-live-top-bar" style={{ flexShrink: 0 }}>
        <div className="mcu-dashboard-filters">
          <label><span>Sesi / Titik</span><b style={{ fontSize: 11 }}>{analisis.sesiCount} / {analisis.totalTitik}</b></label>
          <label><span>Kepatuhan NAB</span><b style={{ fontSize: 11, color: analisis.persen >= 85 ? '#00B894' : '#FF7A00' }}>{analisis.persen}%</b></label>

          {jenisAwal === 'ISBB' && (
            <>
              <label>
                <span>ISBB Maks</span>
                <b style={{ fontSize: 11, color: analisis.deviasiMaks != null && analisis.deviasiMaks > 0 ? '#FF2D2D' : '#00B894' }}>
                  {analisis.isbbMaks != null ? `${analisis.isbbMaks.toFixed(1)} °C` : '-'}
                </b>
              </label>
              <label>
                <span>Rata-rata ISBB</span>
                <b style={{ fontSize: 11 }}>{analisis.isbbRata != null ? `${analisis.isbbRata.toFixed(1)} °C` : '-'}</b>
              </label>
              <label>
                <span>Deviasi Maks NAB</span>
                <b style={{ fontSize: 11, color: analisis.deviasiMaks != null && analisis.deviasiMaks > 0 ? '#FF2D2D' : '#00B894' }}>
                  {analisis.deviasiMaks != null ? `${analisis.deviasiMaks > 0 ? '+' : ''}${analisis.deviasiMaks.toFixed(1)} °C` : '-'}
                </b>
              </label>
            </>
          )}

          {jenisAwal === 'GETARAN' && (
            <>
              <label>
                <span>HAV Maks (NAB 5)</span>
                <b style={{ fontSize: 11, color: analisis.havMaks != null && analisis.havMaks > 5 ? '#FF2D2D' : analisis.havMaks != null && analisis.havMaks >= 2.5 ? '#FF7A00' : '#00B894' }}>
                  {analisis.havMaks != null ? `${formatAngka(analisis.havMaks, 2)} m/s²` : '-'}
                </b>
              </label>
              <label>
                <span>WBV Maks (NAB 0,5)</span>
                <b style={{ fontSize: 11, color: analisis.wbvMaks != null && analisis.wbvMaks > 0.5 ? '#FF2D2D' : analisis.wbvMaks != null && analisis.wbvMaks >= 0.25 ? '#FF7A00' : '#00B894' }}>
                  {analisis.wbvMaks != null ? `${formatAngka(analisis.wbvMaks, 2)} m/s²` : '-'}
                </b>
              </label>
            </>
          )}

          {jenisAwal === 'KIMIA' && (
            <>
              <label>
                <span>Rasio NAB Maks</span>
                <b style={{ fontSize: 11, color: analisis.rasioKimiaMaks != null && analisis.rasioKimiaMaks > 100 ? '#FF2D2D' : analisis.rasioKimiaMaks != null && analisis.rasioKimiaMaks >= 50 ? '#FF7A00' : '#00B894' }}>
                  {analisis.rasioKimiaMaks != null ? `${Math.round(analisis.rasioKimiaMaks)}%` : '-'}
                </b>
              </label>
              <label>
                <span>Zat Melebihi NAB</span>
                <b style={{ fontSize: 11, color: analisis.zatMelebihiCount ? '#FF2D2D' : '#00B894' }}>
                  {analisis.zatMelebihiCount}
                </b>
              </label>
            </>
          )}

          <label>
            <span>Cakupan {tahunIni}</span>
            <b style={{ fontSize: 11 }}>{analisis.cakupanTerukur}/{analisis.cakupanTotal} area</b>
          </label>

          {analisis.evaluasiOtomatis.length > 0 && (
            <label>
              <span>Ukur Ulang</span>
              <b style={{ fontSize: 11, color: analisis.belumEfektifCount > 0 ? '#FF2D2D' : '#00B894' }}>
                {analisis.efektifCount} efektif / {analisis.evaluasiOtomatis.length}
              </b>
            </label>
          )}

          <button type="button" onClick={() => void load()} disabled={loading} className="mcu-dashboard-refresh">
            <RefreshCw size={13} className={loading ? 'animate-spin' : ''} /> Refresh
          </button>
        </div>
        {error && <span style={{ fontSize: 10, color: '#b3261e' }}>{error}</span>}
      </div>

      {/* Baris 1: 3 Grafik Utama */}
      <div className="mcu-live-chart-row" style={{ display: 'grid', gridTemplateColumns: 'repeat(3, minmax(0, 1fr))', gap: 8, flex: 1, minHeight: 0 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head"><div><h2>Kepatuhan NAB</h2><p>{meta.acuan}</p></div></div>
          <div className="mcu-dashboard-chart">
            {adaData ? (
              <MCUChart
                type="doughnut"
                labels={['Memenuhi NAB', 'Tidak Memenuhi NAB', 'Belum Dinilai']}
                values={[analisis.memenuhi, analisis.tidak, analisis.belum]}
                colors={['#00B894', '#FF2D2D', '#778899']}
                centerText={String(analisis.totalTitik)}
                percentLabels
              />
            ) : <Kosong icon={Icon} label={`Belum ada pengukuran ${jenisAwal}`} />}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head">
            <div>
              <h2>
                {jenisAwal === 'ISBB'
                  ? 'ISBB Puncak per Area (°C)'
                  : jenisAwal === 'GETARAN'
                    ? 'Getaran HAV Maks per Area (m/s²)'
                    : 'Indeks Paparan per Zat (% NAB)'}
              </h2>
              <p>
                {jenisAwal === 'ISBB'
                  ? 'Nilai WBGT tertinggi per area · merah jika > NAB beban kerja'
                  : jenisAwal === 'GETARAN'
                    ? 'Hand-Arm Vibration per area · NAB 5 m/s² RMS'
                    : 'Persentase konsentrasi tertinggi terhadap NAB tiap parameter'}
              </p>
            </div>
          </div>
          <div className="mcu-dashboard-chart">
            {jenisAwal === 'ISBB' && analisis.isbbAreaRows.length > 0 ? (
              <MCUChart
                type="bar"
                labels={analisis.isbbAreaRows.map((a) => a.area)}
                values={analisis.isbbAreaRows.map((a) => a.maks)}
                colors={analisis.isbbAreaRows.map((a) => WARNA_ZONA[a.zona])}
                horizontal
                legendLabel="ISBB Maks (°C)"
              />
            ) : jenisAwal === 'GETARAN' && analisis.havAreaRows.length > 0 ? (
              <MCUChart
                type="bar"
                labels={analisis.havAreaRows.map((a) => a.area)}
                values={analisis.havAreaRows.map((a) => a.maks)}
                colors={analisis.havAreaRows.map((a) => WARNA_ZONA[a.zona])}
                horizontal
                legendLabel="HAV Maks (m/s²)"
              />
            ) : jenisAwal === 'KIMIA' && analisis.kimiaParamRows.length > 0 ? (
              <MCUChart
                type="bar"
                labels={analisis.kimiaParamRows.map((p) => p.label)}
                values={analisis.kimiaParamRows.map((p) => p.maksRasio)}
                colors={analisis.kimiaParamRows.map((p) => WARNA_ZONA[p.zona])}
                horizontal
                legendLabel="% terhadap NAB"
              />
            ) : <Kosong icon={Icon} label="Belum ada nilai terukur" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card">
          <div className="card-head">
            <div>
              <h2>
                {jenisAwal === 'ISBB'
                  ? 'Rata-rata ISBB per Beban Kerja'
                  : jenisAwal === 'GETARAN'
                    ? 'Getaran WBV Maks per Area (m/s²)'
                    : 'Indeks Paparan Kimia per Area (% NAB)'}
              </h2>
              <p>
                {jenisAwal === 'ISBB'
                  ? 'Suhu ISBB (°C) menurut kategori aktivitas kerja'
                  : jenisAwal === 'GETARAN'
                    ? 'Whole-Body Vibration per area · NAB 0,5 m/s² RMS'
                    : 'Rasio tertinggi terhadap NAB di tiap area kerja'}
              </p>
            </div>
          </div>
          <div className="mcu-dashboard-chart">
            {jenisAwal === 'ISBB' && analisis.isbbBebanRows.length > 0 ? (
              <MCUChart
                type="bar"
                labels={analisis.isbbBebanRows.map((b) => b.label)}
                values={analisis.isbbBebanRows.map((b) => b.avg)}
                colors={analisis.isbbBebanRows.map((b) => b.warna)}
                horizontal
                legendLabel="Rata-rata ISBB (°C)"
              />
            ) : jenisAwal === 'GETARAN' && analisis.wbvAreaRows.length > 0 ? (
              <MCUChart
                type="bar"
                labels={analisis.wbvAreaRows.map((a) => a.area)}
                values={analisis.wbvAreaRows.map((a) => a.maks)}
                colors={analisis.wbvAreaRows.map((a) => WARNA_ZONA[a.zona])}
                horizontal
                legendLabel="WBV Maks (m/s²)"
              />
            ) : jenisAwal === 'KIMIA' && analisis.kimiaAreaRows.length > 0 ? (
              <MCUChart
                type="bar"
                labels={analisis.kimiaAreaRows.map((a) => a.area)}
                values={analisis.kimiaAreaRows.map((a) => a.maksRasio)}
                colors={analisis.kimiaAreaRows.map((a) => WARNA_ZONA[a.zona])}
                horizontal
                legendLabel="% terhadap NAB"
              />
            ) : <Kosong icon={Icon} label="Belum ada data pembanding" />}
          </div>
        </div>
      </div>

      {/* Baris 2: Distribusi Zona Paparan & Tabel Hasil Pengukuran Tertinggi */}
      <div className="mcu-live-chart-row mcu-live-chart-row--two" style={{ flex: '1 1 0', minHeight: 170 }}>
        <div className="card mcu-dashboard-card">
          <div className="card-head">
            <div>
              <h2>Distribusi Zona Risiko Paparan</h2>
              <p>
                {jenisAwal === 'ISBB'
                  ? 'Aman · Waspada (≤ 1°C di bawah NAB) · Kritis (> NAB)'
                  : 'Aman (< 50% NAB) · Waspada (50–100% NAB) · Kritis (> NAB)'}
              </p>
            </div>
          </div>
          <div className="mcu-dashboard-chart">
            {analisis.dinilaiCount > 0 ? (
              <MCUChart
                type="doughnut"
                labels={['Aman', 'Waspada (Action Level)', 'Kritis (> NAB)']}
                values={[analisis.zonaCount.aman, analisis.zonaCount.waspada, analisis.zonaCount.kritis]}
                colors={['#00B894', '#FF7A00', '#FF2D2D']}
                centerText={String(analisis.dinilaiCount)}
                percentLabels
              />
            ) : <Kosong icon={Icon} label="Belum ada titik dinilai" />}
          </div>
        </div>

        <div className="card mcu-dashboard-card" style={{ display: 'flex', flexDirection: 'column', minHeight: 0 }}>
          <div className="card-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
            <div>
              <h2>{tabTabel === 'kritis' ? 'Ringkasan Pengukuran Tertinggi / Kritis' : 'Efektivitas Pengendalian (Awal vs Ulang)'}</h2>
              <p>
                {tabTabel === 'kritis'
                  ? 'Urutan prioritas paparan untuk laporan manajemen'
                  : 'Perbandingan otomatis pengukuran sebelumnya vs terbaru pada titik yang sama'}
              </p>
            </div>
            <div style={{ display: 'flex', gap: 4, flexShrink: 0 }}>
              <button
                type="button"
                onClick={() => setTabTabel('kritis')}
                style={{
                  padding: '3px 8px',
                  fontSize: 10.5,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: tabTabel === 'kritis' ? 'var(--brand-primary, #ff4d00)' : 'transparent',
                  color: tabTabel === 'kritis' ? '#fff' : 'var(--muted-foreground)',
                  cursor: 'pointer',
                }}
              >
                Titik Kritis
              </button>
              <button
                type="button"
                onClick={() => setTabTabel('evaluasi')}
                style={{
                  padding: '3px 8px',
                  fontSize: 10.5,
                  fontWeight: 600,
                  borderRadius: 6,
                  border: '1px solid var(--border)',
                  background: tabTabel === 'evaluasi' ? 'var(--brand-primary, #ff4d00)' : 'transparent',
                  color: tabTabel === 'evaluasi' ? '#fff' : 'var(--muted-foreground)',
                  cursor: 'pointer',
                }}
              >
                Awal vs Ulang ({analisis.evaluasiOtomatis.length})
              </button>
            </div>
          </div>
          <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '0 2px' }}>
            {tabTabel === 'kritis' ? (
              analisis.titikKritis.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--muted-foreground)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '4px 6px', fontWeight: 600 }}>Area / Titik</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600 }}>
                        {jenisAwal === 'ISBB' ? 'Beban Kerja' : jenisAwal === 'GETARAN' ? 'Jenis' : 'Parameter'}
                      </th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>Hasil</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>NAB</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>
                        {jenisAwal === 'ISBB' ? 'Selisih' : '% NAB'}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {analisis.titikKritis.map((row, idx) => (
                      <tr key={`${row.area}-${row.kode}-${idx}`} style={{ borderBottom: '1px solid var(--border)' }}>
                        <td style={{ padding: '5px 6px' }}>
                          <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{row.area}</div>
                          <div style={{ fontSize: 10, color: 'var(--muted-foreground)' }}>{row.kode} · {row.tanggal}</div>
                        </td>
                        <td style={{ padding: '5px 6px', color: 'var(--muted-foreground)' }}>{row.subLabel}</td>
                        <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 700, color: WARNA_ZONA[row.zona] }}>
                          {row.nilaiTampil}
                        </td>
                        <td style={{ padding: '5px 6px', textAlign: 'right', color: 'var(--muted-foreground)' }}>{row.nabTampil}</td>
                        <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 600, color: WARNA_ZONA[row.zona] }}>
                          {row.indikatorTampil}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              ) : <Kosong icon={Icon} label="Belum ada hasil pengukuran" />
            ) : (
              analisis.evaluasiOtomatis.length > 0 ? (
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 11 }}>
                  <thead>
                    <tr style={{ textAlign: 'left', color: 'var(--muted-foreground)', borderBottom: '1px solid var(--border)' }}>
                      <th style={{ padding: '4px 6px', fontWeight: 600 }}>Area / Titik</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>Awal</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>Ulang</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>Selisih</th>
                      <th style={{ padding: '4px 6px', fontWeight: 600, textAlign: 'right' }}>Evaluasi</th>
                    </tr>
                  </thead>
                  <tbody>
                    {analisis.evaluasiOtomatis.map((ev, idx) => {
                      const warnaEv = ev.statusEvaluasi === 'belum_efektif' ? '#FF2D2D' : '#00B894';
                      const labelEv = ev.statusEvaluasi === 'belum_efektif'
                        ? 'Belum Efektif'
                        : ev.statusEvaluasi === 'efektif'
                          ? 'Efektif'
                          : 'Terjaga';
                      return (
                        <tr key={`${ev.area}-${ev.kode}-${idx}`} style={{ borderBottom: '1px solid var(--border)' }}>
                          <td style={{ padding: '5px 6px' }}>
                            <div style={{ fontWeight: 600, lineHeight: 1.2 }}>{ev.area} · {ev.kode}</div>
                            <div style={{ fontSize: 10, color: 'var(--muted-foreground)' }}>{ev.subLabel} ({ev.tglAwal} → {ev.tglAkhir})</div>
                          </td>
                          <td style={{ padding: '5px 6px', textAlign: 'right', color: 'var(--muted-foreground)' }}>{ev.awalTampil}</td>
                          <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 700, color: warnaEv }}>{ev.akhirTampil}</td>
                          <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 600, color: warnaEv }}>{ev.deltaTampil}</td>
                          <td style={{ padding: '5px 6px', textAlign: 'right', fontWeight: 700, color: warnaEv }}>{labelEv}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              ) : <Kosong icon={Icon} label="Belum ada pengukuran ulang pada titik yang sama" />
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Kosong({ icon: Icon, label }: { icon: typeof Thermometer; label: string }) {
  return (
    <div role="status" style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 6, padding: 12, color: 'var(--muted-foreground)', textAlign: 'center' }}>
      <Icon size={28} style={{ opacity: 0.35, color: 'var(--brand-primary, #ff4d00)' }} />
      <span style={{ fontSize: 11.5, fontWeight: 600 }}>{label}</span>
    </div>
  );
}
