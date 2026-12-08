'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  CheckCircle2,
  Clock,
  Play,
  RotateCcw,
  Search,
  ShieldAlert,
  Timer,
} from 'lucide-react';

import { useAuth } from '@/lib/auth-context';
import {
  evaluasiFitToWork,
  KSS_SCALE,
  RISIKO_KERJA_OPTIONS,
  SHIFT_FTW,
  type ShiftFtw,
  type StatusFtw,
} from '@/lib/fit-to-work';
import {
  IdentityPanel,
  ResultDialog,
  StatusBanner,
  SubmitBar,
  questionnaireAuthHeaders,
  useEmployeeLookup,
  useSubmitStatus,
  type ResultDialogData,
} from '@/components/questionnaire/QuestionnaireUI';

const PVT_TOTAL_TRIALS = 6;

interface RtwNotice {
  status: string;
  jenisSakit: string | null;
  tanggalMulai: string;
  tanggalKembaliKerja: string | null;
  catatanBatasan: string | null;
}

interface HistoryFtwItem {
  tanggal: string;
  shift: string;
  risiko: string;
  tidur24j: number;
  kssSkor: number;
  pvtMeanMs: number | null;
  status: string;
  alasan: string[];
  diisiOleh: string;
}

function todayStr(): string {
  return new Date().toISOString().slice(0, 10);
}

function defaultShift(): ShiftFtw {
  const jam = new Date().getHours();
  return jam >= 17 || jam < 5 ? 'Malam' : 'Pagi';
}

function badgeStatus(status: StatusFtw) {
  if (status === 'UNFIT') {
    return {
      bg: 'rgba(220, 38, 38, 0.10)',
      border: 'rgba(220, 38, 38, 0.35)',
      color: '#B91C1C',
      Icon: ShieldAlert,
      label: 'Currently Unfit',
    };
  }
  if (status === 'FIT_MONITORING') {
    return {
      bg: 'rgba(217, 119, 6, 0.10)',
      border: 'rgba(217, 119, 6, 0.35)',
      color: '#B45309',
      Icon: AlertTriangle,
      label: 'Fit With Note',
    };
  }
  return {
    bg: 'rgba(15, 123, 95, 0.10)',
    border: 'rgba(15, 123, 95, 0.35)',
    color: '#0F7B5F',
    Icon: CheckCircle2,
    label: 'Fit To Work',
  };
}

export default function FitToWorkPage() {
  const { role } = useAuth();
  const isPetugas = ['superuser', 'administrator', 'pic'].includes(String(role ?? ''));

  const { query, setQuery, identity, history, searching, error, search, isEmployee } = useEmployeeLookup('/api/ftw');
  const submitStatus = useSubmitStatus();

  const [cariNik, setCariNik] = useState('');
  const [cariError, setCariError] = useState('');
  const [identityOverride, setIdentityOverride] = useState(identity);
  const [historyList, setHistoryList] = useState<HistoryFtwItem[]>([]);
  const [rtwNotice, setRtwNotice] = useState<RtwNotice | null>(null);

  useEffect(() => {
    setIdentityOverride(identity);
    setHistoryList(history as unknown as HistoryFtwItem[]);
  }, [identity, history]);

  useEffect(() => {
    if (!identity?.nikKaryawan) return;
    let cancelled = false;
    (async () => {
      try {
        const headers = await questionnaireAuthHeaders();
        const q = isPetugas ? `?query=${encodeURIComponent(identity.nikKaryawan)}` : '';
        const res = await fetch(`/api/ftw${q}`, { headers });
        if (!res.ok) return;
        const body = await res.json();
        if (!cancelled) setRtwNotice(body.rtwNotice ?? null);
      } catch {}
    })();
    return () => { cancelled = true; };
  }, [identity?.nikKaryawan, isPetugas]);

  const activeIdentity = identityOverride ?? identity;

  // Form utama
  const [tglFtw, setTglFtw] = useState(todayStr);
  const [shift, setShift] = useState<ShiftFtw>(defaultShift);
  const [pekerjaanRisiko, setPekerjaanRisiko] = useState<string>('Umum');
  const [tidur24j, setTidur24j] = useState<string>('7');
  const [kssSkor, setKssSkor] = useState<number>(3);
  const [obatKantuk, setObatKantuk] = useState(false);
  const [namaObat, setNamaObat] = useState('');
  const [alkohol, setAlkohol] = useState(false);
  const [keluhanFisik, setKeluhanFisik] = useState(false);
  const [keluhanDetail, setKeluhanDetail] = useState('');

  // Tanda vital (opsional)
  const [bukaVital, setBukaVital] = useState(false);
  const [tdSistol, setTdSistol] = useState('');
  const [tdDiastol, setTdDiastol] = useState('');
  const [nadi, setNadi] = useState('');
  const [suhuC, setSuhuC] = useState('');
  const [catatan, setCatatan] = useState('');

  // Tes Reaksi PVT Singkat
  const [pvtPhase, setPvtPhase] = useState<'idle' | 'waiting' | 'ready' | 'done'>('idle');
  const [pvtTrial, setPvtTrial] = useState(0);
  const [pvtTimes, setPvtTimes] = useState<number[]>([]);
  const [pvtFalseStarts, setPvtFalseStarts] = useState(0);
  const [pvtLastMsg, setPvtLastMsg] = useState('');
  const pvtTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pvtStartRef = useRef<number>(0);

  const [dialogData, setDialogData] = useState<ResultDialogData | null>(null);

  const clearPvtTimer = useCallback(() => {
    if (pvtTimerRef.current) {
      clearTimeout(pvtTimerRef.current);
      pvtTimerRef.current = null;
    }
  }, []);

  useEffect(() => () => clearPvtTimer(), [clearPvtTimer]);

  const scheduleNextTrial = useCallback((nextIndex: number) => {
    clearPvtTimer();
    setPvtPhase('waiting');
    setPvtTrial(nextIndex);
    const delayMs = 1500 + Math.floor(Math.random() * 2200);
    pvtTimerRef.current = setTimeout(() => {
      pvtStartRef.current = performance.now();
      setPvtPhase('ready');
    }, delayMs);
  }, [clearPvtTimer]);

  const startPvt = useCallback(() => {
    setPvtTimes([]);
    setPvtFalseStarts(0);
    setPvtLastMsg('');
    scheduleNextTrial(1);
  }, [scheduleNextTrial]);

  const handlePvtAction = useCallback(() => {
    if (pvtPhase === 'waiting') {
      clearPvtTimer();
      setPvtFalseStarts((n) => n + 1);
      setPvtLastMsg('Terlalu cepat — tunggu kotak berubah hijau.');
      scheduleNextTrial(pvtTrial);
      return;
    }
    if (pvtPhase === 'ready') {
      const rt = Math.max(80, Math.round(performance.now() - pvtStartRef.current));
      const nextTimes = [...pvtTimes, rt];
      setPvtTimes(nextTimes);
      setPvtLastMsg(`Respons ${rt} ms`);
      if (pvtTrial >= PVT_TOTAL_TRIALS) {
        setPvtPhase('done');
      } else {
        scheduleNextTrial(pvtTrial + 1);
      }
    }
  }, [pvtPhase, pvtTrial, pvtTimes, clearPvtTimer, scheduleNextTrial]);

  const pvtSummary = useMemo(() => {
    if (pvtTimes.length === 0) return null;
    const meanMs = Math.round(pvtTimes.reduce((a, b) => a + b, 0) / pvtTimes.length);
    const lapses = pvtTimes.filter((t) => t > 500).length;
    return { meanMs, lapses, trials: pvtTimes.length, falseStarts: pvtFalseStarts };
  }, [pvtTimes, pvtFalseStarts]);

  async function handleCariPekerja(e: React.FormEvent) {
    e.preventDefault();
    if (!cariNik.trim()) return;
    setCariError('');
    try {
      const headers = await questionnaireAuthHeaders();
      const res = await fetch(`/api/ftw?query=${encodeURIComponent(cariNik.trim())}`, { headers });
      const body = await res.json();
      if (!res.ok) {
        setCariError(body.error ?? 'Karyawan tidak ditemukan.');
        return;
      }
      setIdentityOverride(body.identity);
      setHistoryList(Array.isArray(body.history) ? body.history : []);
      setRtwNotice(body.rtwNotice ?? null);
    } catch {
      setCariError('Gagal mencari data karyawan.');
    }
  }

  const tidurNum = Number(tidur24j.replace(',', '.'));
  const preview = useMemo(() => {
    const validTidur = Number.isFinite(tidurNum) ? Math.min(24, Math.max(0, tidurNum)) : 7;
    return evaluasiFitToWork({
      tidur24j: validTidur,
      kssSkor,
      pekerjaanRisiko,
      obatKantuk,
      alkohol,
      keluhanFisik,
      pvtMeanMs: pvtPhase === 'done' && pvtSummary ? pvtSummary.meanMs : null,
      pvtLapses: pvtPhase === 'done' && pvtSummary ? pvtSummary.lapses : null,
      tdSistol: tdSistol ? Number(tdSistol) : null,
      tdDiastol: tdDiastol ? Number(tdDiastol) : null,
      nadi: nadi ? Number(nadi) : null,
      suhuC: suhuC ? Number(suhuC.replace(',', '.')) : null,
    });
  }, [
    tidurNum, kssSkor, pekerjaanRisiko, obatKantuk, alkohol, keluhanFisik,
    pvtPhase, pvtSummary, tdSistol, tdDiastol, nadi, suhuC,
  ]);

  function handleReset() {
    setTidur24j('7');
    setKssSkor(3);
    setObatKantuk(false);
    setNamaObat('');
    setAlkohol(false);
    setKeluhanFisik(false);
    setKeluhanDetail('');
    setTdSistol('');
    setTdDiastol('');
    setNadi('');
    setSuhuC('');
    setCatatan('');
    clearPvtTimer();
    setPvtPhase('idle');
    setPvtTimes([]);
    setPvtFalseStarts(0);
    setPvtLastMsg('');
    submitStatus.setStatus('idle');
    submitStatus.setMessage('');
  }

  async function handleSubmit() {
    if (!activeIdentity) {
      submitStatus.failure('Identitas karyawan belum termuat.');
      return;
    }
    if (!Number.isFinite(tidurNum) || tidurNum < 0 || tidurNum > 24) {
      submitStatus.failure('Isi durasi tidur 24 jam dengan angka 0–24.');
      return;
    }
    submitStatus.setStatus('saving');
    submitStatus.setMessage('');
    try {
      const headers = await questionnaireAuthHeaders();
      const res = await fetch('/api/ftw', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          nikTarget: isPetugas ? activeIdentity.nikKaryawan : undefined,
          tglFtw,
          shift,
          pekerjaanRisiko,
          tidur24j: tidurNum,
          kssSkor,
          obatKantuk,
          alkohol,
          keluhanFisik,
          keluhanDetail,
          pvtMeanMs: pvtPhase === 'done' && pvtSummary ? pvtSummary.meanMs : null,
          pvtLapses: pvtPhase === 'done' && pvtSummary ? pvtSummary.lapses : null,
          pvtFalseStarts: pvtPhase === 'done' && pvtSummary ? pvtSummary.falseStarts : null,
          pvtTrials: pvtPhase === 'done' && pvtSummary ? pvtSummary.trials : null,
          tdSistol: tdSistol || null,
          tdDiastol: tdDiastol || null,
          nadi: nadi || null,
          suhuC: suhuC || null,
          catatan: [namaObat.trim() ? `Obat: ${namaObat.trim()}` : '', catatan.trim()].filter(Boolean).join(' · '),
        }),
      });
      const body = await res.json();
      if (!res.ok) {
        submitStatus.failure(body.error ?? 'Gagal menyimpan Fit-to-Work.');
        return;
      }

      const h = body.hasil as ReturnType<typeof evaluasiFitToWork>;
      setDialogData({
        nama: activeIdentity.nama,
        tanggal: `${tglFtw} · Shift ${shift}`,
        lines: [
          { label: 'Durasi Tidur 24j', value: `${tidurNum} jam` },
          { label: 'Skor Kantuk (KSS)', value: `${kssSkor} / 9` },
          ...(pvtSummary ? [{ label: 'Tes Reaksi (PVT)', value: `${pvtSummary.meanMs} ms (${pvtSummary.lapses} lapse)` }] : []),
          {
            label: 'Status Kelayakan',
            value: h.label,
            tone: h.status === 'UNFIT' ? 'bad' : h.status === 'FIT_MONITORING' ? 'warn' : 'good',
          },
        ],
        kesimpulan: h.alasan.length > 0 ? `${h.alasan.join('; ')}. ${h.rekomendasi}` : h.rekomendasi,
        zonaMCU: null,
        mcuUpdated: 0,
      });

      submitStatus.success(`Hasil tersimpan: ${h.label}`);
      await search();
    } catch {
      submitStatus.failure('Terjadi kesalahan jaringan saat menyimpan.');
    }
  }

  const badge = badgeStatus(preview.status);
  const BadgeIcon = badge.Icon;
  const kssAktif = KSS_SCALE.find((k) => k.nilai === kssSkor);

  return (
    <div
      className="relative review-mcu-page app-settings-page space-y-4"
      style={{ overflowY: 'auto', maxHeight: '100%' }}
    >
      <div className="mx-auto flex w-full max-w-5xl flex-col gap-4 pt-3 pb-6">
        {/* Header & Live Readiness Summary */}
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-card p-4">
          <div>
            <h1 className="text-base font-bold text-foreground">Fit-to-Work (FTW) Pre-Shift</h1>
            <p className="text-xs text-muted-foreground">
              Skrining kesiapan kerja, tingkat kantuk (KSS), tes reaksi singkat (PVT), dan tanda vital opsional.
            </p>
          </div>
          <div
            role="status"
            className="flex items-center gap-2.5 rounded-lg border px-3 py-2 text-xs transition-colors"
            style={{ borderColor: badge.border, background: badge.bg }}
          >
            <BadgeIcon size={17} color={badge.color} aria-hidden="true" />
            <div>
              <div className="font-bold" style={{ color: badge.color }}>
                {badge.label}
              </div>
              <div className="text-[11px] text-muted-foreground">
                Tidur {tidurNum} jam | KSS {kssSkor}/9
              </div>
            </div>
          </div>
        </div>

        {isPetugas && (
          <form onSubmit={handleCariPekerja} className="flex flex-wrap items-center gap-2 rounded-xl border border-border bg-card p-3">
            <div className="relative flex-1 min-w-[220px]">
              <Search
                size={14}
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={cariNik}
                onChange={(e) => setCariNik(e.target.value)}
                placeholder="Petugas: cari NIK atau nama pekerja..."
                aria-label="Cari NIK atau nama pekerja"
                className="h-9 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground"
              />
            </div>
            <button
              type="submit"
              className="min-h-[36px] cursor-pointer rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted/50"
            >
              Cari Pekerja
            </button>
            {cariError && <span className="text-xs text-red-600">{cariError}</span>}
          </form>
        )}

        <IdentityPanel
          query={query}
          onQueryChange={setQuery}
          onSearch={() => void search()}
          searching={searching}
          identity={activeIdentity}
          isEmployee={isEmployee}
        />

        {rtwNotice && (
          <div
            role="status"
            className="flex items-start gap-2.5 rounded-xl border p-3.5 text-xs"
            style={{
              borderColor: rtwNotice.status === 'AKTIF' ? 'rgba(220,38,38,0.4)' : 'rgba(217,119,6,0.4)',
              background: rtwNotice.status === 'AKTIF' ? 'rgba(220,38,38,0.08)' : 'rgba(217,119,6,0.08)',
            }}
          >
            <AlertTriangle
              size={16}
              color={rtwNotice.status === 'AKTIF' ? '#B91C1C' : '#B45309'}
              className="mt-0.5 shrink-0"
              aria-hidden="true"
            />
            <div>
              <div
                className="font-bold"
                style={{ color: rtwNotice.status === 'AKTIF' ? '#B91C1C' : '#B45309' }}
              >
                {rtwNotice.status === 'AKTIF'
                  ? `Catatan Pemantauan Sakit Aktif (sejak ${rtwNotice.tanggalMulai})`
                  : `Catatan Return-to-Work (Fit With Note${rtwNotice.tanggalKembaliKerja ? `, Mulai ${rtwNotice.tanggalKembaliKerja}` : ''})`}
              </div>
              <div className="mt-0.5 text-foreground">
                {rtwNotice.catatanBatasan
                  ? `Pembatasan tugas: ${rtwNotice.catatanBatasan}`
                  : 'Pekerja memiliki riwayat pemantauan sakit/RTW. Pastikan penempatan kerja sesuai rekomendasi medis.'}
              </div>
            </div>
          </div>
        )}

        {/* Bagian 1: Konteks Shift & Kesiapan Dasar */}
        <section className="space-y-4 rounded-xl border border-border bg-card p-4">
          <div className="flex items-center gap-2 border-b border-border pb-2.5">
            <Clock size={15} color="#ff4d00" aria-hidden="true" />
            <h2 className="m-0 text-sm font-bold text-foreground">1. Konteks Shift &amp; Kesiapan Dasar</h2>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Tanggal</label>
              <input
                type="date"
                value={tglFtw}
                onChange={(e) => setTglFtw(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Shift Kerja</label>
              <div className="grid h-9 grid-cols-2 gap-1 rounded-lg border border-border bg-background p-1">
                {SHIFT_FTW.map((s) => {
                  const active = shift === s;
                  return (
                    <button
                      key={s}
                      type="button"
                      onClick={() => setShift(s)}
                      aria-pressed={active}
                      className={`cursor-pointer rounded-md text-xs font-semibold transition-colors ${
                        active
                          ? 'bg-primary text-primary-foreground'
                          : 'text-muted-foreground hover:text-foreground'
                      }`}
                    >
                      Shift {s}
                    </button>
                  );
                })}
              </div>
            </div>

            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Risiko Pekerjaan</label>
              <select
                value={pekerjaanRisiko}
                onChange={(e) => setPekerjaanRisiko(e.target.value)}
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              >
                {RISIKO_KERJA_OPTIONS.map((r) => (
                  <option key={r} value={r}>
                    {r}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {/* Durasi Tidur Interaktif */}
          <div className="rounded-lg border border-border bg-background p-3 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label htmlFor="ftw-tidur" className="text-xs font-semibold text-foreground">
                Durasi Tidur 24 Jam Terakhir
              </label>
              <span
                className={`rounded-md px-2 py-0.5 text-xs font-bold ${
                  tidurNum < 6
                    ? 'bg-red-500/15 text-red-600'
                    : tidurNum < 7
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                }`}
              >
                {tidurNum} jam
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <input
                type="range"
                min={0}
                max={12}
                step={0.5}
                value={Math.min(12, Math.max(0, tidurNum))}
                onChange={(e) => setTidur24j(e.target.value)}
                aria-label="Slider durasi tidur"
                className="h-2 flex-1 min-w-[160px] cursor-pointer accent-[#ff4d00]"
              />
              <input
                id="ftw-tidur"
                type="number"
                step="0.5"
                min={0}
                max={24}
                value={tidur24j}
                onChange={(e) => setTidur24j(e.target.value)}
                className="h-9 w-24 rounded-lg border border-border bg-card px-3 text-center text-xs font-bold text-foreground"
              />
            </div>

            <div className="grid grid-cols-5 gap-1.5">
              {[4, 5, 6, 7, 8].map((jam) => {
                const active = Number(tidur24j) === jam;
                return (
                  <button
                    key={jam}
                    type="button"
                    onClick={() => setTidur24j(String(jam))}
                    className={`min-h-[36px] cursor-pointer rounded-lg border text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#ff4d00] bg-[#ff4d00] text-white'
                        : 'border-border bg-card text-foreground hover:bg-muted/50'
                    }`}
                  >
                    {jam} jam
                  </button>
                );
              })}
            </div>
          </div>

          {/* 3 Pertanyaan Skrining */}
          <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
            {[
              {
                label: 'Minum obat dalam 12 jam terakhir (flu, alergi, batuk, pereda nyeri, atau pemicu kantuk)',
                checked: obatKantuk,
                set: setObatKantuk,
              },
              { label: 'Terindikasi konsumsi alkohol', checked: alkohol, set: setAlkohol },
              { label: 'Ada keluhan fisik akut (pusing, demam, atau lemas)', checked: keluhanFisik, set: setKeluhanFisik },
            ].map((item) => (
              <label
                key={item.label}
                className={`flex cursor-pointer items-start gap-2.5 rounded-lg border p-3 text-xs transition-colors ${
                  item.checked
                    ? 'border-red-500/50 bg-red-500/10 text-foreground'
                    : 'border-border bg-background text-foreground hover:bg-muted/30'
                }`}
              >
                <input
                  type="checkbox"
                  checked={item.checked}
                  onChange={(e) => item.set(e.target.checked)}
                  className="mt-0.5 size-4 shrink-0 accent-red-600"
                />
                <span className="leading-snug">{item.label}</span>
              </label>
            ))}
          </div>

          {obatKantuk && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Obat (Opsional)</label>
              <input
                type="text"
                value={namaObat}
                onChange={(e) => setNamaObat(e.target.value)}
                placeholder="Tuliskan nama obat yang diminum jika tahu..."
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
          )}

          {keluhanFisik && (
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Detail Keluhan Fisik</label>
              <input
                type="text"
                value={keluhanDetail}
                onChange={(e) => setKeluhanDetail(e.target.value)}
                placeholder="Tuliskan keluhan fisik singkat..."
                className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
          )}
        </section>

        {/* Bagian 2: Karolinska Sleepiness Scale (KSS) */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <h2 className="m-0 text-sm font-bold text-foreground">
              2. Tingkat Kantuk Saat Ini: Karolinska Sleepiness Scale (KSS 1-9)
            </h2>
            <span
              className="rounded-md px-2.5 py-1 text-xs font-bold"
              style={{
                color: kssSkor >= 8 ? '#B91C1C' : kssSkor >= 6 ? '#B45309' : '#0F7B5F',
                background:
                  kssSkor >= 8
                    ? 'rgba(220,38,38,0.12)'
                    : kssSkor >= 6
                      ? 'rgba(217,119,6,0.12)'
                      : 'rgba(15,123,95,0.12)',
              }}
            >
              Skor {kssSkor}: {kssAktif?.label}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5 lg:grid-cols-9">
            {KSS_SCALE.map((k) => {
              const aktif = kssSkor === k.nilai;
              const warna = k.nilai >= 8 ? '#DC2626' : k.nilai >= 6 ? '#D97706' : '#0F7B5F';
              return (
                <button
                  key={k.nilai}
                  type="button"
                  onClick={() => setKssSkor(k.nilai)}
                  aria-pressed={aktif}
                  title={k.label}
                  className="flex min-h-[60px] cursor-pointer flex-col items-center justify-center gap-1 rounded-lg border p-2 transition-all"
                  style={{
                    borderColor: aktif ? warna : 'var(--border)',
                    borderWidth: aktif ? '2px' : '1px',
                    background: aktif ? warna : 'var(--background)',
                    color: aktif ? '#fff' : 'var(--foreground)',
                  }}
                >
                  <b className="text-sm leading-none">{k.nilai}</b>
                  <span className="text-center text-[10px] leading-tight opacity-85">
                    {k.singkat}
                  </span>
                </button>
              );
            })}
          </div>
        </section>

        {/* Bagian 3: Tes Reaksi Cepat (PVT Singkat) */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-2.5">
            <div className="flex items-center gap-2">
              <Timer size={15} color="#ff4d00" aria-hidden="true" />
              <div>
                <h2 className="m-0 text-sm font-bold text-foreground">3. Tes Reaksi Cepat: PVT Singkat (Opsional)</h2>
                <p className="m-0 text-[11px] text-muted-foreground">
                  {PVT_TOTAL_TRIALS} percobaan (sekitar 25 detik). Klik kotak atau tekan Spasi secepatnya saat berubah hijau.
                </p>
              </div>
            </div>
            <div>
              {pvtPhase === 'idle' ? (
                <button
                  type="button"
                  onClick={startPvt}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg bg-[#ff4d00] px-4 text-xs font-semibold text-white hover:opacity-90"
                >
                  <Play size={13} aria-hidden="true" /> Mulai Tes
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    clearPvtTimer();
                    startPvt();
                  }}
                  className="inline-flex min-h-[38px] cursor-pointer items-center gap-1.5 rounded-lg border border-border bg-background px-4 text-xs font-semibold text-foreground hover:bg-muted/50"
                >
                  <RotateCcw size={13} aria-hidden="true" /> Ulangi
                </button>
              )}
            </div>
          </div>

          {pvtPhase !== 'idle' && (
            <div className="space-y-2.5">
              <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                <div
                  className="h-full bg-[#ff4d00] transition-all duration-200"
                  style={{ width: `${Math.round((pvtTrial / PVT_TOTAL_TRIALS) * 100)}%` }}
                />
              </div>

              {pvtPhase !== 'done' ? (
                <button
                  type="button"
                  onClick={handlePvtAction}
                  className="h-24 w-full cursor-pointer rounded-xl border-2 text-base font-bold transition-colors"
                  style={{
                    borderColor: pvtPhase === 'ready' ? '#059669' : 'var(--border)',
                    background: pvtPhase === 'ready' ? '#10B981' : 'var(--background)',
                    color: pvtPhase === 'ready' ? '#fff' : 'var(--foreground)',
                  }}
                >
                  {pvtPhase === 'ready'
                    ? `KLIK SEKARANG! (${pvtTrial}/${PVT_TOTAL_TRIALS})`
                    : `Tunggu sinyal hijau... (${pvtTrial}/${PVT_TOTAL_TRIALS})`}
                </button>
              ) : (
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                  <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                    <span className="text-muted-foreground">Rata-rata Reaksi: </span>
                    <b className="text-foreground">{pvtSummary?.meanMs ?? 0} ms</b>
                  </div>
                  <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                    <span className="text-muted-foreground">Lapse (&gt;500 ms): </span>
                    <b style={{ color: (pvtSummary?.lapses ?? 0) > 0 ? '#B91C1C' : '#0F7B5F' }}>
                      {pvtSummary?.lapses ?? 0}
                    </b>
                  </div>
                  <div className="rounded-lg border border-border bg-background px-3 py-2 text-xs">
                    <span className="text-muted-foreground">False Start: </span>
                    <b className="text-foreground">{pvtSummary?.falseStarts ?? 0}</b>
                  </div>
                </div>
              )}
              {pvtLastMsg && <div className="text-[11px] text-muted-foreground">{pvtLastMsg}</div>}
            </div>
          )}
        </section>

        {/* Bagian 4: Tanda Vital & Catatan */}
        <section className="space-y-3 rounded-xl border border-border bg-card p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Activity size={15} color="#0F7B5F" aria-hidden="true" />
              <h2 className="m-0 text-sm font-bold text-foreground">
                4. Tanda Vital Singkat (Opsional: Pos Medis/Klinik)
              </h2>
            </div>
            <button
              type="button"
              onClick={() => setBukaVital((v) => !v)}
              className="min-h-[34px] cursor-pointer rounded-lg border border-border bg-background px-3 text-xs font-semibold text-foreground hover:bg-muted/50"
            >
              {bukaVital ? 'Sembunyikan' : 'Isi Tanda Vital'}
            </button>
          </div>

          {bukaVital && (
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">TD Sistol (mmHg)</label>
                <input
                  type="number"
                  placeholder="120"
                  value={tdSistol}
                  onChange={(e) => setTdSistol(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">TD Diastol (mmHg)</label>
                <input
                  type="number"
                  placeholder="80"
                  value={tdDiastol}
                  onChange={(e) => setTdDiastol(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nadi (bpm)</label>
                <input
                  type="number"
                  placeholder="76"
                  value={nadi}
                  onChange={(e) => setNadi(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Suhu (C)</label>
                <input
                  type="number"
                  step="0.1"
                  placeholder="36.5"
                  value={suhuC}
                  onChange={(e) => setSuhuC(e.target.value)}
                  className="h-9 w-full rounded-lg border border-border bg-background px-3 text-xs"
                />
              </div>
            </div>
          )}

          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Catatan Tambahan (Opsional)</label>
            <textarea
              rows={3}
              value={catatan}
              onChange={(e) => setCatatan(e.target.value)}
              placeholder="Catatan tambahan terkait kondisi pekerja..."
              className="w-full rounded-lg border border-border bg-background p-2.5 text-xs text-foreground"
            />
          </div>
        </section>

        {/* Pratinjau Kesimpulan Otomatis */}
        <div
          role="status"
          className="flex items-start gap-3 rounded-xl border p-3.5"
          style={{ borderColor: badge.border, background: badge.bg }}
        >
          <BadgeIcon size={18} color={badge.color} className="mt-0.5 shrink-0" aria-hidden="true" />
          <div className="text-xs">
            <div className="font-bold" style={{ color: badge.color }}>
              Kesimpulan Sementara: {badge.label}
            </div>
            <div className="mt-0.5 text-foreground">
              {preview.alasan.length > 0 ? preview.alasan.join(' | ') : preview.rekomendasi}
            </div>
          </div>
        </div>

        <StatusBanner status={error ? 'error' : submitStatus.status} message={error || submitStatus.message} />

        <SubmitBar
          disabled={!activeIdentity || submitStatus.status === 'saving'}
          saving={submitStatus.status === 'saving'}
          onSubmit={() => void handleSubmit()}
          onReset={handleReset}
          hint="Tanda vital opsional, status tetap disimpulkan otomatis."
        />

        {/* Riwayat Terakhir */}
        {historyList.length > 0 && (
          <section className="rounded-xl border border-border bg-card p-4">
            <h2 className="mb-2.5 text-sm font-bold text-foreground">Riwayat Fit-to-Work Terakhir</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr className="border-b border-border text-left text-muted-foreground">
                    <th className="px-2 py-1.5">Tanggal / Shift</th>
                    <th className="px-2 py-1.5">Risiko</th>
                    <th className="px-2 py-1.5">Tidur</th>
                    <th className="px-2 py-1.5">KSS</th>
                    <th className="px-2 py-1.5">PVT</th>
                    <th className="px-2 py-1.5">Status</th>
                  </tr>
                </thead>
                <tbody>
                  {historyList.slice(0, 8).map((h, i) => {
                    const b = badgeStatus((h.status as StatusFtw) || 'FIT');
                    return (
                      <tr key={`${h.tanggal}-${h.shift}-${i}`} className="border-b border-border">
                        <td className="px-2 py-2 font-semibold">{h.tanggal} | {h.shift}</td>
                        <td className="px-2 py-2 text-muted-foreground">{h.risiko}</td>
                        <td className="px-2 py-2">{h.tidur24j} jam</td>
                        <td className="px-2 py-2">{h.kssSkor}/9</td>
                        <td className="px-2 py-2">{h.pvtMeanMs != null ? `${h.pvtMeanMs} ms` : '-'}</td>
                        <td className="px-2 py-2 font-bold" style={{ color: b.color }}>{b.label}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </section>
        )}

        <ResultDialog data={dialogData} onClose={() => setDialogData(null)} />
      </div>
    </div>
  );
}
