'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
import * as XLSX from 'xlsx';
import {
  Building2,
  Copy,
  Download,
  Edit2,
  Loader2,
  Package,
  Plus,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';

import { Button } from '@/components/ui/button';
import { authFetch } from '@/lib/api-client';
import { useAuth } from '@/lib/auth-context';
import type {
  MasterFaskesMcu,
  MasterParameterMcu,
  VendorPaketMcu,
} from '@/lib/surat-pengantar';
import ParameterChecklistModal from './ParameterChecklistModal';

export default function VendorRekananTab() {
  const { isSuperuser, role } = useAuth();
  const canEdit = isSuperuser || role === 'administrator';

  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [faskes, setFaskes] = useState<MasterFaskesMcu[]>([]);
  const [pakets, setPakets] = useState<VendorPaketMcu[]>([]);
  const [parameters, setParameters] = useState<MasterParameterMcu[]>([]);
  const [selectedFaskesId, setSelectedFaskesId] = useState<string>('');
  const [search, setSearch] = useState('');
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ ok: boolean; text: string } | null>(null);

  // Form Vendor
  const [showFaskesForm, setShowFaskesForm] = useState(false);
  const [editFaskesId, setEditFaskesId] = useState<string | null>(null);
  const [fNama, setFNama] = useState('');
  const [fAlamat, setFAlamat] = useState('');
  const [fKota, setFKota] = useState('');
  const [fPic, setFPic] = useState('');
  const [fTelp, setFTelp] = useState('');
  const [fMouNo, setFMouNo] = useState('');
  const [fMouExp, setFMouExp] = useState('');
  const [fFollowupPaket, setFFollowupPaket] = useState(false);

  // Form Paket
  const [showPaketForm, setShowPaketForm] = useState(false);
  const [editPaketId, setEditPaketId] = useState<string | null>(null);
  const [pNama, setPNama] = useState('');
  const [pKode, setPKode] = useState('');
  const [pDeskripsi, setPDeskripsi] = useState('');
  const [pParamIds, setPParamIds] = useState<string[]>([]);
  const [clModalOpen, setClModalOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const res = await authFetch('/api/surat-pengantar/master?include_inactive=1');
      const fList = (res.faskes ?? []) as MasterFaskesMcu[];
      setFaskes(fList);
      setPakets((res.pakets ?? []) as VendorPaketMcu[]);
      setParameters((res.parameters ?? []) as MasterParameterMcu[]);
      setSelectedFaskesId((prev) =>
        prev && fList.some((x) => x.id === prev) ? prev : fList[0]?.id || '',
      );
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Gagal memuat data vendor rekanan.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const paramNameMap = useMemo(() => {
    const m = new Map<string, string>();
    for (const p of parameters) m.set(p.id, p.nama_parameter);
    return m;
  }, [parameters]);

  const filteredFaskes = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return faskes;
    return faskes.filter(
      (f) =>
        f.nama.toLowerCase().includes(q) ||
        (f.kota || '').toLowerCase().includes(q) ||
        (f.alamat || '').toLowerCase().includes(q),
    );
  }, [faskes, search]);

  const activeFaskes = useMemo(
    () => faskes.find((f) => f.id === selectedFaskesId) || null,
    [faskes, selectedFaskesId],
  );

  const activePakets = useMemo(
    () => pakets.filter((p) => p.faskes_id === selectedFaskesId),
    [pakets, selectedFaskesId],
  );

  function openNewFaskes() {
    setEditFaskesId(null);
    setFNama('');
    setFAlamat('');
    setFKota('');
    setFPic('');
    setFTelp('');
    setFMouNo('');
    setFMouExp('');
    setFFollowupPaket(false);
    setShowFaskesForm(true);
  }

  function openEditFaskes(f: MasterFaskesMcu) {
    setEditFaskesId(f.id);
    setFNama(f.nama);
    setFAlamat(f.alamat || '');
    setFKota(f.kota || '');
    setFPic(f.kontak_pic || '');
    setFTelp(f.telepon || '');
    setFMouNo(f.mou_nomor || '');
    setFMouExp(f.mou_berlaku_sd || '');
    setFFollowupPaket(f.pakai_template_paket_untuk_followup);
    setShowFaskesForm(true);
  }

  async function saveFaskes() {
    if (!fNama.trim()) {
      setNotice({ ok: false, text: 'Nama vendor/faskes wajib diisi.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        nama: fNama.trim(),
        alamat: fAlamat.trim() || null,
        kota: fKota.trim() || null,
        kontak_pic: fPic.trim() || null,
        telepon: fTelp.trim() || null,
        mou_nomor: fMouNo.trim() || null,
        mou_berlaku_sd: fMouExp || null,
        pakai_template_paket_untuk_followup: fFollowupPaket,
      };
      if (editFaskesId) {
        await authFetch('/api/surat-pengantar/master', {
          method: 'PATCH',
          body: JSON.stringify({ entity: 'faskes', id: editFaskesId, data: payload }),
        });
      } else {
        await authFetch('/api/surat-pengantar/master', {
          method: 'POST',
          body: JSON.stringify({ entity: 'faskes', data: payload }),
        });
      }
      setShowFaskesForm(false);
      setNotice({ ok: true, text: 'Data vendor rekanan berhasil disimpan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan vendor.' });
    } finally {
      setSaving(false);
    }
  }

  async function toggleFaskesAktif(f: MasterFaskesMcu) {
    setSaving(true);
    try {
      await authFetch('/api/surat-pengantar/master', {
        method: 'PATCH',
        body: JSON.stringify({ entity: 'faskes', id: f.id, data: { aktif: !f.aktif } }),
      });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal mengubah status.' });
    } finally {
      setSaving(false);
    }
  }

  async function deleteFaskes(f: MasterFaskesMcu) {
    if (!window.confirm(`Hapus permanen vendor "${f.nama}" beserta seluruh paket MoU-nya?`)) return;
    setSaving(true);
    try {
      await authFetch(
        `/api/surat-pengantar/master?entity=faskes&id=${encodeURIComponent(f.id)}`,
        { method: 'DELETE' },
      );
      setNotice({ ok: true, text: `Vendor "${f.nama}" dihapus.` });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus vendor.' });
    } finally {
      setSaving(false);
    }
  }

  function openNewPaket(cloneFrom?: VendorPaketMcu) {
    if (!selectedFaskesId) return;
    setEditPaketId(null);
    setPNama(cloneFrom ? `${cloneFrom.nama_paket} (Salinan)` : '');
    setPKode(cloneFrom?.kode_paket || '');
    setPDeskripsi(cloneFrom?.deskripsi || '');
    setPParamIds(cloneFrom ? [...cloneFrom.parameter_ids] : []);
    setShowPaketForm(true);
  }

  function openEditPaket(p: VendorPaketMcu) {
    setEditPaketId(p.id);
    setPNama(p.nama_paket);
    setPKode(p.kode_paket || '');
    setPDeskripsi(p.deskripsi || '');
    setPParamIds([...p.parameter_ids]);
    setShowPaketForm(true);
  }

  async function savePaket() {
    if (!selectedFaskesId || !pNama.trim()) {
      setNotice({ ok: false, text: 'Nama paket wajib diisi.' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        faskes_id: selectedFaskesId,
        nama_paket: pNama.trim(),
        kode_paket: pKode.trim() || null,
        deskripsi: pDeskripsi.trim() || null,
        parameter_ids: pParamIds,
      };
      if (editPaketId) {
        await authFetch('/api/surat-pengantar/master', {
          method: 'PATCH',
          body: JSON.stringify({ entity: 'paket', id: editPaketId, data: payload }),
        });
      } else {
        await authFetch('/api/surat-pengantar/master', {
          method: 'POST',
          body: JSON.stringify({ entity: 'paket', data: payload }),
        });
      }
      setShowPaketForm(false);
      setNotice({ ok: true, text: 'Paket MoU vendor berhasil disimpan.' });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menyimpan paket.' });
    } finally {
      setSaving(false);
    }
  }

  async function deletePaket(p: VendorPaketMcu) {
    if (!window.confirm(`Hapus permanen paket "${p.nama_paket}"?`)) return;
    setSaving(true);
    try {
      await authFetch(
        `/api/surat-pengantar/master?entity=paket&id=${encodeURIComponent(p.id)}`,
        { method: 'DELETE' },
      );
      setNotice({ ok: true, text: `Paket "${p.nama_paket}" dihapus.` });
      await load();
    } catch (e) {
      setNotice({ ok: false, text: e instanceof Error ? e.message : 'Gagal menghapus paket.' });
    } finally {
      setSaving(false);
    }
  }

  function downloadExcelTemplate() {
    const sample = [
      {
        nama_vendor: activeFaskes?.nama || 'Klinik Tirta Medical Centre',
        nama_paket: 'Paket Lengkap MoU',
        kode_paket: 'PKT-LENGKAP',
        daftar_parameter_dipisah_koma: 'Identitas, Darah Lengkap, Urine Rutin Lengkap, Foto X-ray Toraks',
      },
    ];
    const ws = XLSX.utils.json_to_sheet(sample);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, 'Paket_Vendor');
    XLSX.writeFile(wb, 'Template_Paket_Vendor_MCU.xlsx');
  }

  async function handleImportExcel(e: React.ChangeEvent<HTMLInputElement>) {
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
      const faskesByName = new Map(faskes.map((f) => [f.nama.trim().toLowerCase(), f.id]));
      const paramByName = new Map(
        parameters.map((p) => [p.nama_parameter.trim().toLowerCase(), p.id]),
      );

      const toInsert: Array<Record<string, unknown>> = [];
      for (const r of rows) {
        const vName = String(r.nama_vendor || '').trim().toLowerCase();
        const fId = faskesByName.get(vName);
        const pName = String(r.nama_paket || '').trim();
        if (!fId || !pName) continue;
        const pList = String(r.daftar_parameter_dipisah_koma || '')
          .split(',')
          .map((s) => paramByName.get(s.trim().toLowerCase()))
          .filter((id): id is string => Boolean(id));
        toInsert.push({
          faskes_id: fId,
          nama_paket: pName,
          kode_paket: String(r.kode_paket || '').trim() || null,
          parameter_ids: Array.from(new Set(pList)),
        });
      }
      if (toInsert.length === 0) {
        setNotice({
          ok: false,
          text: 'Tidak ada baris valid. Pastikan nama_vendor cocok dengan vendor yang terdaftar.',
        });
        return;
      }
      await authFetch('/api/surat-pengantar/master', {
        method: 'POST',
        body: JSON.stringify({ entity: 'paket', action: 'bulk_import', rows: toInsert }),
      });
      setNotice({ ok: true, text: `${toInsert.length} paket vendor berhasil diimpor.` });
      await load();
    } catch (err) {
      setNotice({ ok: false, text: err instanceof Error ? err.message : 'Gagal impor Excel.' });
    } finally {
      setSaving(false);
    }
  }

  if (loading) {
    return (
      <div className="flex items-center justify-center py-12 text-xs text-muted-foreground">
        <Loader2 className="mr-2 size-4 animate-spin" aria-hidden="true" />
        Memuat data Vendor Rekanan MCU...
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

      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="relative flex-1 min-w-[220px] max-w-sm">
          <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari vendor atau kota..."
            aria-label="Cari vendor atau kota"
            className="h-10 w-full rounded-lg border border-border bg-card pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button type="button" variant="outline" onClick={downloadExcelTemplate} className="h-9 rounded-lg px-3 text-xs font-semibold">
            <Download className="mr-1.5 size-3.5" aria-hidden="true" />
            Template Excel Paket
          </Button>
          {canEdit && (
            <label className="inline-flex h-9 cursor-pointer items-center rounded-lg border border-border bg-card px-3 text-xs font-semibold text-foreground hover:bg-muted/50">
              <Upload className="mr-1.5 size-3.5" aria-hidden="true" />
              Impor Paket Excel
              <input type="file" accept=".xlsx,.xls,.csv" onChange={handleImportExcel} className="hidden" />
            </label>
          )}
          {canEdit && (
            <Button type="button" onClick={openNewFaskes} className="h-9 rounded-lg px-3.5 text-xs font-semibold">
              <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
              Tambah Vendor
            </Button>
          )}
        </div>
      </div>

      {showFaskesForm && (
        <div className="rounded-xl border border-border bg-card p-4 space-y-3">
          <h3 className="text-sm font-bold text-foreground">
            {editFaskesId ? 'Edit Vendor Rekanan' : 'Tambah Vendor Rekanan Baru'}
          </h3>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Vendor / Klinik *</label>
              <input
                type="text"
                value={fNama}
                onChange={(e) => setFNama(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kota / Area</label>
              <input
                type="text"
                value={fKota}
                onChange={(e) => setFKota(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Alamat Lengkap</label>
              <input
                type="text"
                value={fAlamat}
                onChange={(e) => setFAlamat(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">PIC Vendor</label>
              <input
                type="text"
                value={fPic}
                onChange={(e) => setFPic(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div>
              <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">No. Telepon / WA</label>
              <input
                type="text"
                value={fTelp}
                onChange={(e) => setFTelp(e.target.value)}
                className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">No. MoU</label>
                <input
                  type="text"
                  value={fMouNo}
                  onChange={(e) => setFMouNo(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
              <div>
                <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">MoU Berlaku s.d.</label>
                <input
                  type="date"
                  value={fMouExp}
                  onChange={(e) => setFMouExp(e.target.value)}
                  className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                />
              </div>
            </div>
          </div>
          <label className="flex cursor-pointer items-center gap-2 text-xs text-foreground">
            <input
              type="checkbox"
              checked={fFollowupPaket}
              onChange={(e) => setFFollowupPaket(e.target.checked)}
              className="size-4 accent-primary"
            />
            Gunakan format & alur Paket (non-dokter-rujukan) saat kategori Follow Up
          </label>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="outline" onClick={() => setShowFaskesForm(false)} className="h-9 rounded-lg px-4 text-xs font-semibold">
              Batal
            </Button>
            <Button type="button" onClick={saveFaskes} disabled={saving} className="h-9 rounded-lg px-4 text-xs font-semibold">
              {saving ? 'Menyimpan...' : 'Simpan Vendor'}
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 items-stretch gap-4 lg:grid-cols-12">
        {/* Daftar Vendor */}
        <div className="flex flex-col space-y-2 lg:col-span-5">
          {filteredFaskes.length === 0 ? (
            <div className="flex h-full min-h-[120px] items-center justify-center rounded-xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
              Belum ada vendor rekanan yang sesuai.
            </div>
          ) : (
            filteredFaskes.map((f) => {
              const selected = f.id === selectedFaskesId;
              const jmlPaket = pakets.filter((p) => p.faskes_id === f.id).length;
              return (
                <div
                  key={f.id}
                  className={`rounded-xl border p-3 transition-colors ${
                    selected
                      ? 'border-primary bg-primary/5'
                      : 'border-border bg-card hover:bg-muted/30'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <button
                      type="button"
                      onClick={() => setSelectedFaskesId(f.id)}
                      className="flex-1 cursor-pointer text-left"
                    >
                      <div className="flex items-center gap-2">
                        <Building2 className="size-4 shrink-0 text-primary" aria-hidden="true" />
                        <span className="text-xs font-bold text-foreground">{f.nama}</span>
                        {!f.aktif && (
                          <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold text-muted-foreground">
                            Nonaktif
                          </span>
                        )}
                      </div>
                      <p className="mt-1 text-[11px] text-muted-foreground">
                        {f.alamat || 'Alamat belum diisi'} {f.kota ? `(${f.kota})` : ''}
                      </p>
                      <div className="mt-1.5 flex flex-wrap gap-2 text-[10px] text-muted-foreground">
                        <span>{jmlPaket} paket MoU</span>
                        {f.mou_berlaku_sd && <span>MoU s.d. {f.mou_berlaku_sd}</span>}
                        {f.pakai_template_paket_untuk_followup && (
                          <span className="rounded bg-amber-500/15 px-1.5 py-0.5 font-semibold text-amber-700 dark:text-amber-300">
                            Follow Up: Format Paket
                          </span>
                        )}
                      </div>
                    </button>
                    {canEdit && (
                      <div className="flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEditFaskes(f)}
                          aria-label={`Edit ${f.nama}`}
                          className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
                        >
                          <Edit2 className="size-3.5" aria-hidden="true" />
                        </button>
                        {isSuperuser && (
                          <button
                            type="button"
                            onClick={() => deleteFaskes(f)}
                            aria-label={`Hapus ${f.nama}`}
                            className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-red-500 hover:bg-red-500/10"
                          >
                            <Trash2 className="size-3.5" aria-hidden="true" />
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Paket MoU milik Vendor terpilih */}
        <div className="flex flex-col lg:col-span-7">
          {!activeFaskes ? (
            <div className="flex h-full min-h-[120px] items-center justify-center rounded-xl border border-border bg-card p-6 text-center text-xs text-muted-foreground">
              Pilih vendor di sebelah kiri untuk mengelola paket MoU-nya.
            </div>
          ) : (
            <div className="h-full rounded-xl border border-border bg-card p-4 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
                <div>
                  <h3 className="text-sm font-bold text-foreground">
                    Paket MoU: {activeFaskes.nama}
                  </h3>
                  <p className="text-[11px] text-muted-foreground">
                    Rincian parameter pada setiap paket dipakai untuk menghitung selisih Pemeriksaan Tambahan otomatis.
                  </p>
                </div>
                <div className="flex items-center gap-2">
                  {canEdit && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => toggleFaskesAktif(activeFaskes)}
                      className="h-9 rounded-lg px-3 text-xs font-semibold"
                    >
                      {activeFaskes.aktif ? 'Nonaktifkan Vendor' : 'Aktifkan Vendor'}
                    </Button>
                  )}
                  {canEdit && (
                    <Button type="button" onClick={() => openNewPaket()} className="h-9 rounded-lg px-3.5 text-xs font-semibold">
                      <Plus className="mr-1.5 size-3.5" aria-hidden="true" />
                      Tambah Paket
                    </Button>
                  )}
                </div>
              </div>

              {showPaketForm && (
                <div className="rounded-lg border border-border bg-muted/30 p-3 space-y-3">
                  <h4 className="text-xs font-bold text-foreground">
                    {editPaketId ? 'Edit Paket MoU' : 'Tambah Paket MoU Baru'}
                  </h4>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Nama Paket *</label>
                      <input
                        type="text"
                        value={pNama}
                        onChange={(e) => setPNama(e.target.value)}
                        placeholder="Misal: Paket Lengkap / Paket Basic"
                        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Kode Paket</label>
                      <input
                        type="text"
                        value={pKode}
                        onChange={(e) => setPKode(e.target.value)}
                        placeholder="Misal: PKT-A"
                        className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                      />
                    </div>
                  </div>
                  <div>
                    <label className="mb-1 block text-[11px] font-semibold text-muted-foreground">Catatan / Deskripsi Paket</label>
                    <input
                      type="text"
                      value={pDeskripsi}
                      onChange={(e) => setPDeskripsi(e.target.value)}
                      className="h-10 w-full rounded-lg border border-border bg-background px-3 text-xs text-foreground"
                    />
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-background px-3 py-2">
                    <span className="text-xs text-foreground">
                      Parameter tercakup: <b>{pParamIds.length}</b> item
                    </span>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => setClModalOpen(true)}
                      className="min-h-[40px] text-xs"
                    >
                      Pilih Parameter Paket
                    </Button>
                  </div>
                  <div className="flex justify-end gap-2">
                    <Button type="button" variant="outline" onClick={() => setShowPaketForm(false)} className="min-h-[40px]">
                      Batal
                    </Button>
                    <Button type="button" onClick={savePaket} disabled={saving} className="min-h-[40px]">
                      {saving ? 'Menyimpan...' : 'Simpan Paket'}
                    </Button>
                  </div>
                </div>
              )}

              {activePakets.length === 0 ? (
                <div className="py-8 text-center text-xs text-muted-foreground">
                  Belum ada paket MoU terdaftar untuk vendor ini. Klik &quot;Tambah Paket&quot; untuk mendaftarkan paket.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {activePakets.map((p) => (
                    <div key={p.id} className="rounded-lg border border-border bg-background p-3">
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-2">
                            <Package className="size-4 text-primary" aria-hidden="true" />
                            <span className="text-xs font-bold text-foreground">{p.nama_paket}</span>
                            {p.kode_paket && (
                              <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
                                {p.kode_paket}
                              </span>
                            )}
                          </div>
                          {p.deskripsi && (
                            <p className="mt-1 text-[11px] text-muted-foreground">{p.deskripsi}</p>
                          )}
                        </div>
                        {canEdit && (
                          <div className="flex items-center gap-1">
                            <button
                              type="button"
                              onClick={() => openNewPaket(p)}
                              title="Duplikat paket ini"
                              aria-label={`Duplikat paket ${p.nama_paket}`}
                              className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
                            >
                              <Copy className="size-3.5" aria-hidden="true" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditPaket(p)}
                              aria-label={`Edit paket ${p.nama_paket}`}
                              className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-muted-foreground hover:text-foreground"
                            >
                              <Edit2 className="size-3.5" aria-hidden="true" />
                            </button>
                            {isSuperuser && (
                              <button
                                type="button"
                                onClick={() => deletePaket(p)}
                                aria-label={`Hapus paket ${p.nama_paket}`}
                                className="flex min-h-[36px] min-w-[36px] cursor-pointer items-center justify-center rounded-lg border border-border bg-card text-red-500 hover:bg-red-500/10"
                              >
                                <Trash2 className="size-3.5" aria-hidden="true" />
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                      <div className="mt-2 flex flex-wrap gap-1">
                        {p.parameter_ids.slice(0, 12).map((pid) => (
                          <span
                            key={pid}
                            className="rounded border border-border bg-muted/40 px-1.5 py-0.5 text-[10px] text-foreground"
                          >
                            {paramNameMap.get(pid) || pid}
                          </span>
                        ))}
                        {p.parameter_ids.length > 12 && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            +{p.parameter_ids.length - 12} parameter lainnya
                          </span>
                        )}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      <ParameterChecklistModal
        open={clModalOpen}
        title={`Parameter Paket: ${pNama || 'Baru'}`}
        subtitle="Centang seluruh pemeriksaan yang sudah termasuk di dalam paket MoU ini."
        parameters={parameters}
        selectedIds={pParamIds}
        onClose={() => setClModalOpen(false)}
        onSave={(ids) => {
          setPParamIds(ids);
          setClModalOpen(false);
        }}
      />
    </div>
  );
}
