'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Copy,
  Download,
  Edit2,
  Loader2,
  Plus,
  Save,
  Trash2,
  Upload,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import CenteredTabs, { type CenteredTabItem } from '@/components/ui/centered-tabs';
import { authFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import type {
  MasterDokterRujukan,
  MasterKategoriMcu,
  MasterMatrixMcu,
  MasterParameterMcu,
  SuratPengantarConfig,
} from '@/lib/surat-pengantar';
import ParameterChecklistModal from './ParameterChecklistModal';

type SubSection = 'matrix' | 'kategori' | 'parameter' | 'dokter' | 'config';

export default function ReferensiMcuTab() {
  const { isSuperuser, role } = useAuth();
  const canManageOps = isSuperuser || role === 'administrator';

  const [sub, setSub] = useState<SubSection>('matrix');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  const [kategoris, setKategoris] = useState<MasterKategoriMcu[]>([]);
  const [matrices, setMatrices] = useState<MasterMatrixMcu[]>([]);
  const [parameters, setParameters] = useState<MasterParameterMcu[]>([]);
  const [dokters, setDokters] = useState<MasterDokterRujukan[]>([]);
  const [sites, setSites] = useState<string[]>([]);
  const [clients, setClients] = useState<string[]>([]);
  const [config, setConfig] = useState<SuratPengantarConfig>({
    nomor_prefix: 'MC',
    nomor_kode_perusahaan: 'QSHE-BDM',
    nomor_kode_lokasi: 'HO',
    riwayat_hari: 30,
    metode_pembayaran: ['Perusahaan', 'Mandiri', 'BPJS'],
    template_wa: '',
  });
  const [metodeText, setMetodeText] = useState('Perusahaan, Mandiri, BPJS');

  // Matrix form
  const [showMatrixForm, setShowMatrixForm] = useState(false);
  const [editMatrixId, setEditMatrixId] = useState<string | null>(null);
  const [mNama, setMNama] = useState('');
  const [mKat, setMKat] = useState('');
  const [mSite, setMSite] = useState('');
  const [mClient, setMClient] = useState('');
  const [mJabatan, setMJabatan] = useState('');
  const [mParamIds, setMParamIds] = useState<string[]>([]);
  const [mClOpen, setMClOpen] = useState(false);

  // Kategori form
  const [showKatForm, setShowKatForm] = useState(false);
  const [editKatId, setEditKatId] = useState<string | null>(null);
  const [kKode, setKKode] = useState('');
  const [kLabel, setKLabel] = useState('');
  const [kShort, setKShort] = useState('');
  const [kTarget, setKTarget] = useState<'AKTIF' | 'NON_AKTIF_CALON' | 'SEMUA'>('SEMUA');
  const [kBatasDup, setKBatasDup] = useState(0);
  const [kDokter, setKDokter] = useState(false);
  const [kManual, setKManual] = useState(true);
  const [kBatch, setKBatch] = useState(true);
  const [kHra, setKHra] = useState(false);
  const [kParagraf, setKParagraf] = useState('');
  const [kParamIds, setKParamIds] = useState<string[]>([]);
  const [kClOpen, setKClOpen] = useState(false);

  // Parameter form
  const [showParamForm, setShowParamForm] = useState(false);
  const [editParamId, setEditParamId] = useState<string | null>(null);
  const [pmKat, setPmKat] = useState('');
  const [pmSub, setPmSub] = useState('');
  const [pmNama, setPmNama] = useState('');
  const [pmWriteIn, setPmWriteIn] = useState(false);

  // Dokter form
  const [dNama, setDNama] = useState('');
  const [dSpec, setDSpec] = useState('');

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/surat-pengantar/master?include_inactive=1');
      const kList = (res.kategoris ?? []) as MasterKategoriMcu[];
      setKategoris(kList);
      setMatrices((res.matrices ?? []) as MasterMatrixMcu[]);
      setParameters((res.parameters ?? []) as MasterParameterMcu[]);
      setDokters((res.dokters ?? []) as MasterDokterRujukan[]);
      setSites((res.sites ?? []) as string[]);
      setClients((res.clients ?? []) as string[]);
      if (res.config) {
        const cfg = res.config as SuratPengantarConfig;
        setConfig(cfg);
        setMetodeText((cfg.metode_pembayaran ?? []).join(', '));
      }
      if (!mKat && kList[0]) setMKat(kList[0].kode);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat referensi MCU.');
    } finally {
      setLoading(false);
    }
  }, [mKat]);

  useEffect(() => {
    void load();
  }, [load]);

  const paramNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of parameters) m.set(p.id, p.nama_parameter);
    return m;
  }, [parameters]);

  // Matrix CRUD
  function openNewMatrix(cloneFrom?: MasterMatrixMcu) {
    setEditMatrixId(null);
    setMNama(cloneFrom ? `${cloneFrom.nama_matrix} (Salinan)` : '');
    setMKat(cloneFrom?.kategori_kode || kategoris[0]?.kode || '');
    setMSite(cloneFrom?.site || '');
    setMClient(cloneFrom?.client || '');
    setMJabatan(cloneFrom?.jabatan || '');
    setMParamIds(cloneFrom ? [...cloneFrom.required_parameter_ids] : []);
    setShowMatrixForm(true);
  }

  function openEditMatrix(m: MasterMatrixMcu) {
    setEditMatrixId(m.id);
    setMNama(m.nama_matrix);
    setMKat(m.kategori_kode);
    setMSite(m.site || '');
    setMClient(m.client || '');
    setMJabatan(m.jabatan || '');
    setMParamIds([...m.required_parameter_ids]);
    setShowMatrixForm(true);
  }

  async function saveMatrix() {
    if (!mNama.trim() || !mKat) {
      setNotice({ ok: false, text: 'Nama matrix dan kategori MCU wajib diisi.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        nama_matrix: mNama.trim(),
        kategori_kode: mKat,
        site: mSite.trim() || null,
        client: mClient.trim() || null,
        jabatan: mJabatan.trim() || null,
        required_parameter_ids: mParamIds,
      };
      if (editMatrixId) {
        await authFetch('/api/surat-pengantar/master', {
          method: 'PATCH',
          body: JSON.stringify({ entity: 'matrix', id: editMatrixId, data: payload }),
        });
      } else {
        await authFetch('/api/surat-pengantar/master', {
          method: 'POST',
          body: JSON.stringify({ entity: 'matrix', data: payload }),
        });
      }
      setShowMatrixForm(false);
      setNotice({ ok: true, text: 'Matrix MCU berhasil disimpan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan matrix.' });
    } finally {
      setSaving(false);
    }
  }

  function downloadMatrixTemplate() {
    const sample = [
      {
        nama_matrix: 'Matrix Driver Site A',
        kategori_kode: kategoris[0]?.kode || 'ANNUAL',
        site: sites[0] || '',
        client: clients[0] || '',
        jabatan: 'Driver',
        daftar_parameter_dipisah_koma: 'Identitas, Darah Lengkap, Urine Rutin Lengkap, Audiometri',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Matrix_MCU');
    XLSX.writeFile(wb, 'Template_Matrix_MCU.xlsx');
  }

  async function handleImportMatrixExcel(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setSaving(true);
    setNotice(null);
    try {
      const buf = await file.arrayBuffer();
      const wb = XLSX.read(buf);
      const ws = wb.Sheets[wb.SheetNames[0]];
      const rows = XLSX.utils.sheet_to_json<Record<string, string>>(ws);
      const paramByName = new Map(
        parameters.map((p) => [p.nama_parameter.trim().toLowerCase(), p.id]),
      );
      const katCodes = new Set(kategoris.map((k) => k.kode));

      const toInsert: Array<Record<string, unknown>> = [];
      for (const r of rows) {
        const nama = String(r.nama_matrix || '').trim();
        const kat = String(r.kategori_kode || '').trim();
        if (!nama || !katCodes.has(kat)) continue;
        const pIds = String(r.daftar_parameter_dipisah_koma || '')
          .split(',')
          .map((s) => paramByName.get(s.trim().toLowerCase()))
          .filter((id): id is string => Boolean(id));
        toInsert.push({
          nama_matrix: nama,
          kategori_kode: kat,
          site: String(r.site || '').trim() || null,
          client: String(r.client || '').trim() || null,
          jabatan: String(r.jabatan || '').trim() || null,
          required_parameter_ids: Array.from(new Set(pIds)),
        });
      }
      if (toInsert.length === 0) {
        setNotice({ ok: false, text: 'Tidak ada baris valid. Pastikan kategori_kode sesuai.' });
        return;
      }
      await authFetch('/api/surat-pengantar/master', {
        method: 'POST',
        body: JSON.stringify({ entity: 'matrix', action: 'bulk_import', rows: toInsert }),
      });
      setNotice({ ok: true, text: `${toInsert.length} matrix MCU berhasil diimpor.` });
      await load();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Gagal impor matrix.' });
    } finally {
      setSaving(false);
    }
  }

  // Kategori CRUD (Superuser)
  function openEditKategori(k: MasterKategoriMcu) {
    setEditKatId(k.id);
    setKKode(k.kode);
    setKLabel(k.nama_label);
    setKShort(k.short_label);
    setKTarget(k.target_status_karyawan);
    setKBatasDup(k.batas_duplikat_hari);
    setKDokter(k.butuh_dokter_rujukan);
    setKManual(k.izinkan_manual_checklist);
    setKBatch(k.izinkan_batch);
    setKHra(k.gunakan_hra);
    setKParagraf(k.template_paragraf || '');
    setKParamIds([...(k.required_parameter_ids || [])]);
    setShowKatForm(true);
  }

  async function saveKategori() {
    if (!kKode.trim() || !kLabel.trim()) {
      setNotice({ ok: false, text: 'Kode dan label kategori wajib diisi.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        kode: kKode.trim().toUpperCase().replace(/\s+/g, '_'),
        nama_label: kLabel.trim(),
        short_label: (kShort || kLabel).trim(),
        target_status_karyawan: kTarget,
        batas_duplikat_hari: Number(kBatasDup) || 0,
        butuh_dokter_rujukan: kDokter,
        izinkan_manual_checklist: kManual,
        izinkan_batch: kBatch,
        gunakan_hra: kHra,
        template_paragraf: kParagraf.trim() || null,
        required_parameter_ids: kParamIds,
      };
      if (editKatId) {
        await authFetch('/api/surat-pengantar/master', {
          method: 'PATCH',
          body: JSON.stringify({ entity: 'kategori', id: editKatId, data: payload }),
        });
      } else {
        await authFetch('/api/surat-pengantar/master', {
          method: 'POST',
          body: JSON.stringify({ entity: 'kategori', data: payload }),
        });
      }
      setShowKatForm(false);
      setNotice({ ok: true, text: 'Kategori MCU berhasil disimpan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan kategori.' });
    } finally {
      setSaving(false);
    }
  }

  async function saveParam() {
    if (!pmKat.trim() || !pmNama.trim()) {
      setNotice({ ok: false, text: 'Kategori utama dan nama parameter wajib diisi.' });
      return;
    }
    setSaving(true);
    try {
      const payload = {
        kategori_utama: pmKat.trim().toUpperCase(),
        sub_kategori: pmSub.trim().toUpperCase() || null,
        nama_parameter: pmNama.trim(),
        is_write_in: pmWriteIn,
        write_in_template: pmWriteIn ? 'Kadar ({val}) Dalam Darah' : null,
      };
      if (editParamId) {
        await authFetch('/api/surat-pengantar/master', {
          method: 'PATCH',
          body: JSON.stringify({ entity: 'parameter', id: editParamId, data: payload }),
        });
      } else {
        await authFetch('/api/surat-pengantar/master', {
          method: 'POST',
          body: JSON.stringify({ entity: 'parameter', data: payload }),
        });
      }
      setShowParamForm(false);
      setEditParamId(null);
      setPmNama('');
      setNotice({ ok: true, text: 'Parameter pemeriksaan disimpan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan parameter.' });
    } finally {
      setSaving(false);
    }
  }

  async function addDokter() {
    if (!dNama.trim()) return;
    setSaving(true);
    try {
      await authFetch('/api/surat-pengantar/master', {
        method: 'POST',
        body: JSON.stringify({
          entity: 'dokter',
          data: { nama_gelar: dNama.trim(), spesialisasi: dSpec.trim() || null },
        }),
      });
      setDNama('');
      setDSpec('');
      setNotice({ ok: true, text: 'Dokter rujukan ditambahkan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menambah dokter.' });
    } finally {
      setSaving(false);
    }
  }

  async function deleteEntity(entity: string, id: string, label: string) {
    if (!window.confirm(`Hapus permanen "${label}"?`)) return;
    setSaving(true);
    try {
      await authFetch(
        `/api/surat-pengantar/master?entity=${encodeURIComponent(entity)}&id=${encodeURIComponent(id)}`,
        { method: 'DELETE' },
      );
      setNotice({ ok: true, text: `"${label}" berhasil dihapus.` });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus data.' });
    } finally {
      setSaving(false);
    }
  }

  async function saveConfig() {
    setSaving(true);
    setNotice(null);
    try {
      const payload: SuratPengantarConfig = {
        ...config,
        riwayat_hari: Number(config.riwayat_hari) || 30,
        metode_pembayaran: metodeText
          .split(',')
          .map((s) => s.trim())
          .filter(Boolean),
      };
      await authFetch('/api/surat-pengantar/master', {
        method: 'POST',
        body: JSON.stringify({ entity: 'config', data: payload }),
      });
      setNotice({ ok: true, text: 'Konfigurasi format surat & WhatsApp disimpan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan konfigurasi.' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Memuat referensi standar MCU...
      </div>
    );
  }

  if (error) {
    return (
      <div role="alert" className="rounded-xl border border-red-500/40 bg-red-500/10 p-4 text-xs text-red-600">
        {error}
      </div>
    );
  }

  const subTabs: CenteredTabItem<SubSection>[] = [
    { key: 'matrix', label: 'Matrix Khusus', count: matrices.length },
    { key: 'kategori', label: 'Kategori & Standar', count: kategoris.length },
    { key: 'parameter', label: 'Kamus Parameter', count: parameters.length },
    { key: 'dokter', label: 'Dokter Rujukan', count: dokters.length },
    { key: 'config', label: 'Format Surat & WA' },
  ];

  return (
    <div className="space-y-4">
      {notice && (
        <div
          role="status"
          className={`rounded-lg border px-3 py-2 text-xs ${
            notice.ok
              ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
              : 'border-red-500/40 bg-red-500/10 text-red-600'
          }`}
        >
          {notice.text}
        </div>
      )}

      <CenteredTabs
        tabs={subTabs}
        active={sub}
        onChange={setSub}
        ariaLabel="Sub-menu Referensi Standar MCU"
        compact
        align="left"
      />

      {sub === 'matrix' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Atur kebutuhan parameter khusus per Site, Client/User, atau Jabatan. Sistem menggabungkannya dengan standar kategori & HRA.
            </p>
            <div className="flex flex-wrap gap-2">
              <Button type="button" variant="outline" onClick={downloadMatrixTemplate} className="h-9 rounded-lg px-3 text-xs font-semibold">
                <Download className="mr-1.5 size-3.5" aria-hidden="true" />
                Template Excel
              </Button>
              {canManageOps && (
                <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted/50">
                  <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
                  Impor Excel
                  <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportMatrixExcel} className="hidden" />
                </label>
              )}
              {canManageOps && (
                <Button type="button" onClick={() => openNewMatrix()} className="h-9 rounded-lg px-3.5 text-xs font-semibold">
                  <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
                  Tambah Matrix
                </Button>
              )}
            </div>
          </div>

          {showMatrixForm && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <h3 className="text-xs font-bold text-foreground">
                {editMatrixId ? 'Edit Matrix Khusus' : 'Tambah Matrix Khusus'}
              </h3>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Matrix *</label>
                  <input
                    type="text"
                    value={mNama}
                    onChange={(e) => setMNama(e.target.value)}
                    placeholder="Misal: Matrix Client A - Annual"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kategori MCU *</label>
                  <select
                    value={mKat}
                    onChange={(e) => setMKat(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  >
                    {kategoris.map((k) => (
                      <option key={k.kode} value={k.kode}>
                        {k.nama_label}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Site (Kosong = Semua)</label>
                  <input
                    type="text"
                    list="matrix-sites-list"
                    value={mSite}
                    onChange={(e) => setMSite(e.target.value)}
                    placeholder="Opsional"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  />
                  <datalist id="matrix-sites-list">
                    {sites.map((s) => (
                      <option key={s} value={s} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Client / User (Kosong = Semua)</label>
                  <input
                    type="text"
                    list="matrix-clients-list"
                    value={mClient}
                    onChange={(e) => setMClient(e.target.value)}
                    placeholder="Opsional"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  />
                  <datalist id="matrix-clients-list">
                    {clients.map((c) => (
                      <option key={c} value={c} />
                    ))}
                  </datalist>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Filter Jabatan (Opsional)</label>
                  <input
                    type="text"
                    value={mJabatan}
                    onChange={(e) => setMJabatan(e.target.value)}
                    placeholder="Misal: Driver / Operator"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                  />
                </div>
                <div className="flex items-end">
                  <Button type="button" variant="outline" onClick={() => setMClOpen(true)} className="min-h-[40px] w-full text-xs">
                    Pilih Parameter ({mParamIds.length})
                  </Button>
                </div>
              </div>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowMatrixForm(false)} className="min-h-[40px]">
                  Batal
                </Button>
                <Button type="button" onClick={saveMatrix} disabled={saving} className="min-h-[40px]">
                  {saving ? 'Menyimpan...' : 'Simpan Matrix'}
                </Button>
              </div>
            </div>
          )}

          {matrices.length === 0 ? (
            <div className="rounded-xl border border-border bg-card p-8 text-center text-xs text-muted-foreground">
              Belum ada matrix khusus. Klik &quot;Tambah Matrix&quot; atau impor dari Excel.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {matrices.map((m) => (
                <div key={m.id} className="rounded-xl border border-border bg-card p-3.5 space-y-2">
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <div className="text-xs font-bold text-foreground">{m.nama_matrix}</div>
                      <div className="mt-1 flex flex-wrap gap-1.5 text-[10px] text-muted-foreground">
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 font-semibold text-primary">
                          {m.kategori_kode}
                        </span>
                        {m.site && <span className="rounded bg-muted px-1.5 py-0.5">Site: {m.site}</span>}
                        {m.client && <span className="rounded bg-muted px-1.5 py-0.5">Client: {m.client}</span>}
                        {m.jabatan && <span className="rounded bg-muted px-1.5 py-0.5">Jabatan: {m.jabatan}</span>}
                      </div>
                    </div>
                    {canManageOps && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openNewMatrix(m)}
                          title="Duplikat matrix"
                          aria-label={`Duplikat ${m.nama_matrix}`}
                          className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
                        >
                          <Copy className="size-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditMatrix(m)}
                          aria-label={`Edit ${m.nama_matrix}`}
                          className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
                        >
                          <Edit2 className="size-3.5" />
                        </button>
                        {isSuperuser && (
                          <button
                            type="button"
                            onClick={() => deleteEntity('matrix', m.id, m.nama_matrix)}
                            aria-label={`Hapus ${m.nama_matrix}`}
                            className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="size-3.5" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {m.required_parameter_ids.slice(0, 10).map((pid) => (
                      <span key={pid} className="rounded border border-border bg-background px-1.5 py-0.5 text-[10px]">
                        {paramNameMap.get(pid) || pid}
                      </span>
                    ))}
                    {m.required_parameter_ids.length > 10 && (
                      <span className="text-[10px] font-semibold text-primary">
                        +{m.required_parameter_ids.length - 10} lainnya
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {sub === 'kategori' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Aturan kategori MCU, standar parameter internal wajib, batas hari anti-duplikat, dan template paragraf.
            </p>
            {isSuperuser && (
              <Button
                type="button"
                onClick={() => {
                  setEditKatId(null);
                  setKKode('');
                  setKLabel('');
                  setKShort('');
                  setKTarget('SEMUA');
                  setKBatasDup(0);
                  setKDokter(false);
                  setKManual(true);
                  setKBatch(true);
                  setKHra(false);
                  setKParagraf('');
                  setKParamIds([]);
                  setShowKatForm(true);
                }}
                className="h-9 rounded-lg px-3.5 text-xs font-semibold"
              >
                <Plus className="mr-1.5 size-3.5" />
                Tambah Kategori
              </Button>
            )}
          </div>

          {showKatForm && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kode Unik *</label>
                  <input
                    type="text"
                    value={kKode}
                    disabled={Boolean(editKatId)}
                    onChange={(e) => setKKode(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs disabled:opacity-50"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Label Lengkap *</label>
                  <input
                    type="text"
                    value={kLabel}
                    onChange={(e) => setKLabel(e.target.value)}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Target Karyawan</label>
                  <select
                    value={kTarget}
                    onChange={(e) => setKTarget(e.target.value as 'AKTIF' | 'NON_AKTIF_CALON' | 'SEMUA')}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                  >
                    <option value="SEMUA">Semua (Aktif & Calon)</option>
                    <option value="AKTIF">Hanya Karyawan Aktif</option>
                    <option value="NON_AKTIF_CALON">Calon / Rehire</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Batas Anti-Duplikat (Hari)</label>
                  <input
                    type="number"
                    value={kBatasDup}
                    onChange={(e) => setKBatasDup(Number(e.target.value))}
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                  />
                </div>
              </div>
              <div className="flex flex-wrap gap-4 text-xs">
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={kDokter} onChange={(e) => setKDokter(e.target.checked)} />
                  Butuh Dokter Rujukan
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={kManual} onChange={(e) => setKManual(e.target.checked)} />
                  Izinkan Checklist Manual
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={kBatch} onChange={(e) => setKBatch(e.target.checked)} />
                  Izinkan Batch
                </label>
                <label className="flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" checked={kHra} onChange={(e) => setKHra(e.target.checked)} />
                  Gunakan HRA Jabatan
                </label>
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Template Paragraf Surat</label>
                <textarea
                  rows={2}
                  value={kParagraf}
                  onChange={(e) => setKParagraf(e.target.value)}
                  className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
                />
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Button type="button" variant="outline" onClick={() => setKClOpen(true)} className="min-h-[40px] text-xs">
                  Standar Parameter Wajib ({kParamIds.length} dipilih)
                </Button>
                <div className="flex gap-2">
                  <Button type="button" variant="outline" onClick={() => setShowKatForm(false)} className="min-h-[40px]">
                    Batal
                  </Button>
                  <Button type="button" onClick={saveKategori} disabled={saving} className="min-h-[40px]">
                    Simpan Kategori
                  </Button>
                </div>
              </div>
            </div>
          )}

          <div className="space-y-2">
            {kategoris.map((k) => (
              <div key={k.id} className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-border bg-card p-3">
                <div>
                  <div className="flex items-center gap-2">
                    <span className="text-xs font-bold text-foreground">{k.nama_label}</span>
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                      {k.kode}
                    </span>
                    {k.batas_duplikat_hari > 0 && (
                      <span className="rounded bg-amber-500/15 px-1.5 py-0.5 text-[10px] font-semibold text-amber-700 dark:text-amber-300">
                        Anti-duplikat {k.batas_duplikat_hari} hari
                      </span>
                    )}
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">
                    Target: {k.target_status_karyawan} | Standar Wajib: {(k.required_parameter_ids || []).length} parameter
                  </p>
                </div>
                {isSuperuser && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEditKategori(k)}
                      aria-label={`Edit ${k.nama_label}`}
                      className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
                    >
                      <Edit2 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEntity('kategori', k.id, k.nama_label)}
                      aria-label={`Hapus ${k.nama_label}`}
                      className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'parameter' && (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <p className="text-xs text-muted-foreground">
              Kamus tunggal seluruh parameter pemeriksaan MCU yang menjadi acuan Paket Vendor, Matrix, dan Checklist Manual.
            </p>
            {isSuperuser && (
              <Button
                type="button"
                onClick={() => {
                  setEditParamId(null);
                  setPmKat('LABORATORIUM');
                  setPmSub('');
                  setPmNama('');
                  setPmWriteIn(false);
                  setShowParamForm(true);
                }}
                className="h-9 rounded-lg px-3.5 text-xs font-semibold"
              >
                <Plus className="mr-1.5 size-3.5" />
                Tambah Parameter
              </Button>
            )}
          </div>

          {showParamForm && (
            <div className="rounded-xl border border-border bg-card p-4 space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kategori Utama *</label>
                  <input
                    type="text"
                    value={pmKat}
                    onChange={(e) => setPmKat(e.target.value)}
                    placeholder="LABORATORIUM / PENUNJANG"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Sub Kategori (Opsional)</label>
                  <input
                    type="text"
                    value={pmSub}
                    onChange={(e) => setPmSub(e.target.value)}
                    placeholder="HEMATOLOGI / FUNGSI HATI"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Parameter *</label>
                  <input
                    type="text"
                    value={pmNama}
                    onChange={(e) => setPmNama(e.target.value)}
                    placeholder="Misal: Anti HBs Kuantitatif"
                    className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
                  />
                </div>
              </div>
              <label className="flex cursor-pointer items-center gap-2 text-xs">
                <input type="checkbox" checked={pmWriteIn} onChange={(e) => setPmWriteIn(e.target.checked)} />
                Parameter dengan input teks bebas (write-in)
              </label>
              <div className="flex justify-end gap-2">
                <Button type="button" variant="outline" onClick={() => setShowParamForm(false)} className="min-h-[40px]">
                  Batal
                </Button>
                <Button type="button" onClick={saveParam} disabled={saving} className="min-h-[40px]">
                  Simpan Parameter
                </Button>
              </div>
            </div>
          )}

          <div className="max-h-[460px] overflow-y-auto rounded-xl border border-border bg-card divide-y divide-border">
            {parameters.map((p) => (
              <div key={p.id} className="flex items-center justify-between gap-2 px-3 py-2 text-xs">
                <div>
                  <span className="font-semibold text-foreground">{p.nama_parameter}</span>
                  <span className="ml-2 text-[10px] text-muted-foreground">
                    {p.kategori_utama} {p.sub_kategori ? `/ ${p.sub_kategori}` : ''}
                  </span>
                </div>
                {isSuperuser && (
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        setEditParamId(p.id);
                        setPmKat(p.kategori_utama);
                        setPmSub(p.sub_kategori || '');
                        setPmNama(p.nama_parameter);
                        setPmWriteIn(p.is_write_in);
                        setShowParamForm(true);
                      }}
                      aria-label={`Edit ${p.nama_parameter}`}
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded border border-border bg-background text-muted-foreground hover:text-foreground"
                    >
                      <Edit2 className="size-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => deleteEntity('parameter', p.id, p.nama_parameter)}
                      aria-label={`Hapus ${p.nama_parameter}`}
                      className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded border border-border bg-background text-red-500 hover:bg-red-500/10"
                    >
                      <Trash2 className="size-3.5" />
                    </button>
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'dokter' && (
        <div className="space-y-3">
          {canManageOps && (
            <div className="flex flex-wrap gap-2 rounded-xl border border-border bg-card p-3">
              <input
                type="text"
                value={dNama}
                onChange={(e) => setDNama(e.target.value)}
                placeholder="Nama / Gelar (mis. Dokter Sp. PD)"
                className="h-10 flex-1 min-w-[180px] rounded-lg border border-border bg-background px-3 text-xs"
              />
              <input
                type="text"
                value={dSpec}
                onChange={(e) => setDSpec(e.target.value)}
                placeholder="Spesialisasi (opsional)"
                className="h-10 flex-1 min-w-[160px] rounded-lg border border-border bg-background px-3 text-xs"
              />
              <Button type="button" onClick={addDokter} disabled={saving} className="min-h-[40px] text-xs">
                <Plus className="mr-1 size-4" />
                Tambah
              </Button>
            </div>
          )}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 md:grid-cols-3">
            {dokters.map((d) => (
              <div key={d.id} className="flex items-center justify-between rounded-lg border border-border bg-card px-3 py-2 text-xs">
                <div>
                  <div className="font-semibold text-foreground">{d.nama_gelar}</div>
                  {d.spesialisasi && <div className="text-[10px] text-muted-foreground">{d.spesialisasi}</div>}
                </div>
                {isSuperuser && (
                  <button
                    type="button"
                    onClick={() => deleteEntity('dokter', d.id, d.nama_gelar)}
                    aria-label={`Hapus ${d.nama_gelar}`}
                    className="flex min-h-[34px] min-w-[34px] cursor-pointer items-center justify-center rounded border border-border bg-background text-red-500 hover:bg-red-500/10"
                  >
                    <Trash2 className="size-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>
      )}

      {sub === 'config' && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Prefix Nomor</label>
              <input
                type="text"
                value={config.nomor_prefix}
                onChange={(e) => setConfig({ ...config, nomor_prefix: e.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kode Perusahaan</label>
              <input
                type="text"
                value={config.nomor_kode_perusahaan}
                onChange={(e) => setConfig({ ...config, nomor_kode_perusahaan: e.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kode Lokasi</label>
              <input
                type="text"
                value={config.nomor_kode_lokasi}
                onChange={(e) => setConfig({ ...config, nomor_kode_lokasi: e.target.value })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Jendela Riwayat Lookup (Hari)</label>
              <input
                type="number"
                value={config.riwayat_hari}
                onChange={(e) => setConfig({ ...config, riwayat_hari: Number(e.target.value) })}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
              />
            </div>
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Metode Pembayaran (pisahkan dengan koma)</label>
            <input
              type="text"
              value={metodeText}
              onChange={(e) => setMetodeText(e.target.value)}
              className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs"
            />
          </div>
          <div>
            <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">
              Template Pesan WhatsApp (variabel: {'{pemohon}'}, {'{nama}'}, {'{nik}'}, {'{kategori}'}, {'{faskes}'}, {'{no_surat}'}, {'{link}'})
            </label>
            <textarea
              rows={3}
              value={config.template_wa}
              onChange={(e) => setConfig({ ...config, template_wa: e.target.value })}
              className="w-full rounded-lg border border-border bg-background p-2.5 text-xs"
            />
          </div>
          {isSuperuser && (
            <div className="flex justify-end">
              <Button type="button" onClick={saveConfig} disabled={saving} className="h-9 rounded-lg px-4 text-xs font-semibold">
                <Save className="mr-1.5 size-3.5" />
                Simpan Konfigurasi
              </Button>
            </div>
          )}
        </div>
      )}

      <ParameterChecklistModal
        open={mClOpen}
        title={`Parameter Matrix: ${mNama || 'Baru'}`}
        parameters={parameters}
        selectedIds={mParamIds}
        onClose={() => setMClOpen(false)}
        onSave={(ids) => {
          setMParamIds(ids);
          setMClOpen(false);
        }}
      />

      <ParameterChecklistModal
        open={kClOpen}
        title={`Standar Parameter Wajib: ${kLabel || 'Kategori'}`}
        parameters={parameters}
        selectedIds={kParamIds}
        onClose={() => setKClOpen(false)}
        onSave={(ids) => {
          setKParamIds(ids);
          setKClOpen(false);
        }}
      />
    </div>
  );
}
