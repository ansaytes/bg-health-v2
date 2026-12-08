'use client';

import { useEffect, useMemo, useState } from 'react';
import { Check, Search, X } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { MasterParameterMcu } from '@/lib/surat-pengantar';

interface ParameterChecklistModalProps {
  open: boolean;
  title: string;
  subtitle?: string;
  parameters: MasterParameterMcu[];
  selectedIds: string[];
  writeInValues?: Record<string, string>;
  onClose: () => void;
  onSave: (selectedIds: string[], writeInValues: Record<string, string>) => void;
}

export default function ParameterChecklistModal({
  open,
  title,
  subtitle,
  parameters,
  selectedIds,
  writeInValues = {},
  onClose,
  onSave,
}: ParameterChecklistModalProps) {
  const [query, setQuery] = useState('');
  const [draftIds, setDraftIds] = useState<Set<string>>(new Set(selectedIds));
  const [draftWriteIn, setDraftWriteIn] = useState<Record<string, string>>(writeInValues);

  useEffect(() => {
    if (!open) return;
    setDraftIds(new Set(selectedIds));
    setDraftWriteIn(writeInValues);
    setQuery('');
  }, [open, selectedIds, writeInValues]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const grouped = useMemo(() => {
    const q = query.trim().toLowerCase();
    const filtered = parameters.filter((p) => {
      if (!p.aktif) return false;
      if (!q) return true;
      return (
        p.nama_parameter.toLowerCase().includes(q) ||
        p.kategori_utama.toLowerCase().includes(q) ||
        (p.sub_kategori || '').toLowerCase().includes(q)
      );
    });

    const catMap = new Map<
      string,
      { direct: MasterParameterMcu[]; subs: Map<string, MasterParameterMcu[]> }
    >();

    for (const p of filtered) {
      if (!catMap.has(p.kategori_utama)) {
        catMap.set(p.kategori_utama, { direct: [], subs: new Map() });
      }
      const entry = catMap.get(p.kategori_utama)!;
      if (p.sub_kategori) {
        if (!entry.subs.has(p.sub_kategori)) entry.subs.set(p.sub_kategori, []);
        entry.subs.get(p.sub_kategori)!.push(p);
      } else {
        entry.direct.push(p);
      }
    }
    return Array.from(catMap.entries());
  }, [parameters, query]);

  if (!open) return null;

  const toggleId = (id: string) => {
    setDraftIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const toggleGroup = (items: MasterParameterMcu[]) => {
    const allChecked = items.length > 0 && items.every((i) => draftIds.has(i.id));
    setDraftIds((prev) => {
      const next = new Set(prev);
      for (const item of items) {
        if (allChecked) next.delete(item.id);
        else next.add(item.id);
      }
      return next;
    });
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="param-checklist-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-3 sm:p-5"
      onClick={onClose}
    >
      <div
        className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-xl border border-border bg-card text-foreground shadow-lg"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-border bg-muted/40 px-4 py-3">
          <div>
            <h2 id="param-checklist-title" className="text-sm font-bold text-foreground">
              {title}
            </h2>
            {subtitle && (
              <p className="mt-0.5 text-xs text-muted-foreground">{subtitle}</p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup checklist parameter"
            className="flex min-h-[44px] min-w-[44px] cursor-pointer items-center justify-center rounded-lg border border-border bg-background text-muted-foreground hover:text-foreground"
          >
            <X className="size-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-border px-4 py-2.5">
          <div className="relative flex-1 min-w-[200px]">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Cari parameter pemeriksaan..."
              aria-label="Cari parameter pemeriksaan"
              className="h-10 w-full rounded-lg border border-border bg-background pl-9 pr-3 text-xs text-foreground focus:border-primary focus:outline-none"
            />
          </div>
          <span className="rounded-md border border-border bg-muted/50 px-2.5 py-1 text-xs font-semibold text-foreground">
            {draftIds.size} parameter dipilih
          </span>
        </div>

        <div className="flex-1 overflow-y-auto p-4">
          {grouped.length === 0 ? (
            <div className="py-12 text-center text-xs text-muted-foreground">
              Tidak ada parameter yang cocok dengan pencarian Anda.
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
              {grouped.map(([catName, group]) => {
                const allCatItems = [
                  ...group.direct,
                  ...Array.from(group.subs.values()).flat(),
                ];
                const allCatChecked =
                  allCatItems.length > 0 && allCatItems.every((i) => draftIds.has(i.id));

                return (
                  <div
                    key={catName}
                    className="flex flex-col overflow-hidden rounded-lg border border-border bg-background"
                  >
                    <div className="flex items-center justify-between gap-2 border-b border-border bg-muted/50 px-3 py-2">
                      <span className="text-[11px] font-bold uppercase tracking-wide text-foreground">
                        {catName}
                      </span>
                      <label className="flex cursor-pointer items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                        <input
                          type="checkbox"
                          checked={allCatChecked}
                          onChange={() => toggleGroup(allCatItems)}
                          className="size-3.5 accent-primary"
                        />
                        Semua
                      </label>
                    </div>

                    <div className="divide-y divide-border/50 p-2 space-y-1">
                      {group.direct.map((item) => (
                        <div key={item.id} className="pt-1 first:pt-0">
                          <label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/40">
                            <input
                              type="checkbox"
                              checked={draftIds.has(item.id)}
                              onChange={() => toggleId(item.id)}
                              className="mt-0.5 size-3.5 shrink-0 accent-primary"
                            />
                            <span className="leading-snug text-foreground">{item.nama_parameter}</span>
                          </label>
                          {item.is_write_in && draftIds.has(item.id) && (
                            <input
                              type="text"
                              value={draftWriteIn[item.id] || ''}
                              onChange={(e) =>
                                setDraftWriteIn((prev) => ({ ...prev, [item.id]: e.target.value }))
                              }
                              placeholder="Isi detail (mis. Timbal / Merkuri)"
                              className="mt-1 ml-6 h-8 w-[calc(100%-1.5rem)] rounded border border-border bg-card px-2 text-[11px] text-foreground focus:border-primary focus:outline-none"
                            />
                          )}
                        </div>
                      ))}

                      {Array.from(group.subs.entries()).map(([subName, subItems]) => {
                        const allSubChecked =
                          subItems.length > 0 && subItems.every((i) => draftIds.has(i.id));
                        return (
                          <div key={subName} className="pt-2">
                            <div className="mb-1 flex items-center justify-between rounded bg-muted/40 px-2 py-1">
                              <span className="text-[10px] font-bold uppercase text-muted-foreground">
                                {subName}
                              </span>
                              <label className="flex cursor-pointer items-center gap-1 text-[10px] text-muted-foreground">
                                <input
                                  type="checkbox"
                                  checked={allSubChecked}
                                  onChange={() => toggleGroup(subItems)}
                                  className="size-3 accent-primary"
                                />
                                All
                              </label>
                            </div>
                            {subItems.map((item) => (
                              <div key={item.id}>
                                <label className="flex cursor-pointer items-start gap-2 rounded px-1.5 py-1 text-xs hover:bg-muted/40">
                                  <input
                                    type="checkbox"
                                    checked={draftIds.has(item.id)}
                                    onChange={() => toggleId(item.id)}
                                    className="mt-0.5 size-3.5 shrink-0 accent-primary"
                                  />
                                  <span className="leading-snug text-foreground">
                                    {item.nama_parameter}
                                  </span>
                                </label>
                                {item.is_write_in && draftIds.has(item.id) && (
                                  <input
                                    type="text"
                                    value={draftWriteIn[item.id] || ''}
                                    onChange={(e) =>
                                      setDraftWriteIn((prev) => ({
                                        ...prev,
                                        [item.id]: e.target.value,
                                      }))
                                    }
                                    placeholder="Isi jenis logam berat / catatan"
                                    className="mt-1 ml-6 h-8 w-[calc(100%-1.5rem)] rounded border border-border bg-card px-2 text-[11px] text-foreground focus:border-primary focus:outline-none"
                                  />
                                )}
                              </div>
                            ))}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-border bg-muted/30 px-4 py-3">
          <Button type="button" variant="outline" onClick={onClose} className="min-h-[44px]">
            Batal
          </Button>
          <Button
            type="button"
            onClick={() => onSave(Array.from(draftIds), draftWriteIn)}
            className="min-h-[44px]"
          >
            <Check className="mr-1.5 size-4" aria-hidden="true" />
            Terapkan ({draftIds.size})
          </Button>
        </div>
      </div>
    </div>
  );
}
