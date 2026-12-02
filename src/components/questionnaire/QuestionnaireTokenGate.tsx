'use client';

import React, { useState, useEffect } from 'react';
import { Lock, Clock, AlertCircle, LogOut, CheckCircle2 } from 'lucide-react';
import type { EmployeeIdentityView } from './QuestionnaireUI';
import PasswordInput from '@/components/ui/password-input';

const STORAGE_KEY = 'bg_health_qtoken';

export interface StoredQuestionnaireSession {
  token: string;
  expiresAt: number;
  identity: EmployeeIdentityView;
}

export function getStoredSession(): StoredQuestionnaireSession | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const data = JSON.parse(raw) as StoredQuestionnaireSession;
    if (!data || typeof data.expiresAt !== 'number' || data.expiresAt <= Date.now()) {
      sessionStorage.removeItem(STORAGE_KEY);
      return null;
    }
    return data;
  } catch {
    return null;
  }
}

export function saveStoredSession(data: StoredQuestionnaireSession): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(data));
  } catch {}
}

export function clearStoredSession(): void {
  if (typeof window === 'undefined') return;
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {}
}

interface QuestionnaireTokenGateProps {
  children: React.ReactNode;
}

export default function QuestionnaireTokenGate({ children }: QuestionnaireTokenGateProps) {
  const [session, setSession] = useState<StoredQuestionnaireSession | null>(null);
  const [mounted, setMounted] = useState(false);
  const [remainingMinutes, setRemainingMinutes] = useState(30);

  const [nik, setNik] = useState('');
  const [pin, setPin] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    setMounted(true);
    const existing = getStoredSession();
    if (existing) {
      setSession(existing);
      setRemainingMinutes(Math.max(1, Math.ceil((existing.expiresAt - Date.now()) / (60 * 1000))));
    }
  }, []);

  useEffect(() => {
    if (!session) return;
    const interval = setInterval(() => {
      const remaining = session.expiresAt - Date.now();
      if (remaining <= 0) {
        clearStoredSession();
        setSession(null);
        setError('Sesi One-Time Token Anda telah berakhir (lewat 30 menit). Silakan verifikasi ulang untuk melanjutkan.');
      } else {
        setRemainingMinutes(Math.max(1, Math.ceil(remaining / (60 * 1000))));
      }
    }, 15000); // per 15 detik

    return () => clearInterval(interval);
  }, [session]);

  const handleVerify = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nik.trim()) {
      setError('Masukkan NIK Karyawan atau NIK KTP Anda.');
      return;
    }
    if (!pin.trim()) {
      setError('Masukkan Tanggal Lahir atau NIK KTP untuk verifikasi identitas.');
      return;
    }

    setLoading(true);
    setError('');
    try {
      const res = await fetch('/api/kuesioner/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ nik: nik.trim(), pin: pin.trim() }),
      });
      const data = await res.json();
      if (!res.ok) {
        throw new Error(data.error || 'Verifikasi identitas gagal.');
      }

      const newSession: StoredQuestionnaireSession = {
        token: data.token,
        expiresAt: data.expiresAt,
        identity: data.identity,
      };
      saveStoredSession(newSession);
      setSession(newSession);
      setRemainingMinutes(30);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menghubungi server verifikasi.');
    } finally {
      setLoading(false);
    }
  };

  const handleEndSession = () => {
    clearStoredSession();
    setSession(null);
    setNik('');
    setPin('');
    setError('');
  };

  if (!mounted) {
    return (
      <div style={{ padding: 40, textAlign: 'center', color: 'var(--muted-foreground)' }}>
        Memeriksa sesi kuesioner...
      </div>
    );
  }

  // Jika belum ada One-Time Token atau token kadaluarsa: Gate Verifikasi.
  // Tata letak: kartu di tengah viewport, gaya native macOS (panel ringkas,
  // tanpa bayangan besar / glow / emoji). Mobile aman (max-width 100%, scroll vertikal).
  if (!session) {
    const inputBase: React.CSSProperties = {
      width: '100%',
      height: 40,
      minHeight: 40,
      padding: '0 12px',
      borderRadius: 7,
      border: '1px solid var(--border)',
      background: 'var(--background)',
      color: 'var(--foreground)',
      fontSize: 13,
      outline: 'none',
      transition: 'border-color 0.15s, box-shadow 0.15s',
    };
    return (
      <div
        style={{
          width: '100%',
          minHeight: '100dvh',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '24px 16px',
          background: 'var(--background)',
        }}
      >
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Verifikasi Responden"
          style={{
            width: '100%',
            maxWidth: 400,
            background: 'var(--card)',
            borderRadius: 12,
            border: '1px solid var(--border)',
            boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
            overflow: 'hidden',
          }}
        >
          {/* Judul panel */}
          <div style={{ padding: '18px 20px 0' }}>
            <h2 style={{ fontSize: 15, fontWeight: 700, margin: 0, color: 'var(--foreground)', letterSpacing: '-0.01em' }}>
              Verifikasi Responden
            </h2>
            <p style={{ fontSize: 11.5, color: 'var(--muted-foreground)', margin: '6px 0 0', lineHeight: 1.5 }}>
              Masukkan NIK karyawan dan tanggal lahir untuk mulai mengisi kuesioner.
              Sesi aktif selama 30 menit, tanpa perlu login akun.
            </p>
          </div>

          {error && (
            <div
              role="alert"
              style={{
                margin: '14px 20px 0',
                padding: '9px 12px',
                borderRadius: 7,
                background: 'rgba(255, 59, 48, 0.08)',
                border: '1px solid rgba(255, 59, 48, 0.28)',
                color: '#d32f2f',
                fontSize: 12,
                lineHeight: 1.4,
                display: 'flex',
                gap: 8,
                alignItems: 'flex-start',
              }}
            >
              <AlertCircle size={15} style={{ flexShrink: 0, marginTop: 1 }} />
              <span>{error}</span>
            </div>
          )}

          <form onSubmit={handleVerify} style={{ padding: '16px 20px 20px', display: 'flex', flexDirection: 'column', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', marginBottom: 5 }}>
                NIK Karyawan
              </label>
              <input
                type="text"
                inputMode="numeric"
                value={nik}
                onChange={(e) => setNik(e.target.value)}
                placeholder="Contoh: 230802778"
                disabled={loading}
                autoComplete="off"
                className="focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 focus-visible:border-[var(--primary)]"
                style={inputBase}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 11.5, fontWeight: 600, color: 'var(--muted-foreground)', marginBottom: 5 }}>
                Tanggal Lahir
              </label>
              <PasswordInput
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="ddmmyyyy (mis. 17081995)"
                disabled={loading}
                autoComplete="off"
                className="focus-visible:ring-2 focus-visible:ring-[var(--primary)]/40 focus-visible:border-[var(--primary)]"
                inputStyle={inputBase}
                visibleLabel="Sembunyikan tanggal lahir"
                hiddenLabel="Tampilkan tanggal lahir"
              />
            </div>

            <button
              type="submit"
              disabled={loading}
              className="login-btn"
              style={{ marginTop: 4, opacity: loading ? 0.7 : 1 }}
            >
              {loading ? 'Memverifikasi…' : 'Mulai Pengisian'}
            </button>
          </form>

          <div style={{ borderTop: '1px solid var(--border)', padding: '12px 20px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontSize: 10.5, color: 'var(--muted-foreground)' }}>
              <Lock size={12} style={{ flexShrink: 0 }} />
              <span>Identitas terenkripsi sesuai UU No. 27/2022 (PDP).</span>
            </div>
          </div>
        </div>
      </div>
    );
  }

  // Jika One-Time Token Aktif: Tampilkan Banner Sesi + Render Form Kuesioner (macOS Toolbar)
  return (
    <div style={{ display: 'flex', flexDirection: 'column', minHeight: '100%' }}>
      {/* Banner Sesi 30 Menit macOS Toolbar Style */}
      <div
        style={{
          background: 'var(--card)',
          borderBottom: '1px solid var(--border)',
          padding: '8px 16px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: 10,
          fontSize: 12,
          position: 'sticky',
          top: 0,
          zIndex: 20,
          boxShadow: '0 1px 3px rgba(0,0,0,0.04)',
          fontFamily: '-apple-system, BlinkMacSystemFont, "SF Pro Text", "SF Pro Display", sans-serif',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 9px',
              borderRadius: 6,
              background: 'rgba(0,184,148,0.12)',
              color: '#00806a',
              fontWeight: 600,
              fontSize: 11,
            }}
          >
            <CheckCircle2 size={13} /> Sesi Responden Terverifikasi
          </span>
          <span style={{ fontWeight: 600, color: 'var(--foreground)' }}>
            {session.identity.nama} (NIK: {session.identity.nikKaryawan || session.identity.nationalId})
          </span>
          {session.identity.departemen && (
            <span style={{ color: 'var(--muted-foreground)' }}>• {session.identity.departemen}</span>
          )}
          <span style={{ color: 'var(--muted-foreground)' }}>• {session.identity.site}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '3px 9px',
              borderRadius: 6,
              background: remainingMinutes <= 5 ? 'rgba(255, 59, 48, 0.12)' : 'rgba(255, 149, 0, 0.12)',
              color: remainingMinutes <= 5 ? '#FF3B30' : '#FF9500',
              fontWeight: 600,
              fontSize: 11,
            }}
          >
            <Clock size={12} /> Sisa Sesi: {remainingMinutes} Menit
          </span>

          <button
            type="button"
            onClick={handleEndSession}
            title="Keluar dari sesi untuk mengosongkan tablet/perangkat"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 5,
              padding: '4px 10px',
              borderRadius: 6,
              border: '1px solid var(--border)',
              background: 'var(--background)',
              color: 'var(--foreground)',
              fontSize: 11,
              fontWeight: 500,
              cursor: 'pointer',
              transition: 'background 0.15s ease',
            }}
          >
            <LogOut size={12} /> Selesai / Ganti Akun
          </button>
        </div>
      </div>

      <div style={{ flex: 1 }}>{children}</div>
    </div>
  );
}
