'use client';

// Pengaturan Akun di tab "Akun & Pengguna" halaman Pengaturan.
// Menampilkan data akun sendiri (nama & email) plus kartu expandable untuk
// mengganti password dan email. Semua role dapat memakai; superuser juga
// memiliki panel UserManagement terpisah untuk mengelola seluruh pengguna.
//
// Password diubah lewat endpoint /api/auth?change-password (memerlukan sesi aktif);
// email diubah via supabase.auth.updateUser() dari klien anon (Supabase Auth).
import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { useAuth } from '@/lib/auth-context';
import { supabase } from '@/lib/supabase';
import { usePopup, Popup } from '@/lib/popup';
import { validatePasswordPolicy, PASSWORD_RULES_PLACEHOLDER } from '@/app/api/auth/change-password-action';
import PasswordInput from '@/components/ui/password-input';

export default function AccountSettings() {
  const { user, profile } = useAuth();
  const { popup, popupState, closePopup } = usePopup();

  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [savingPassword, setSavingPassword] = useState(false);
  const [newEmail, setNewEmail] = useState('');
  const [savingEmail, setSavingEmail] = useState(false);
  // Kartu expandable: hanya satu bagian yang terbuka pada satu waktu.
  const [openSection, setOpenSection] = useState<'password' | 'email' | null>(null);
  const toggle = (section: 'password' | 'email') =>
    setOpenSection((cur) => (cur === section ? null : section));

  const currentEmail = profile?.username || user?.email || '';
  const displayName = profile?.full_name || profile?.username || user?.email || 'Pengguna';

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const issues = validatePasswordPolicy(newPassword);
    if (issues.length > 0) {
      popup({
        type: 'warn',
        title: 'Password Belum Memenuhi Syarat',
        message: `Perlu ${issues.join(', ')}. Ketuk kolom password untuk melihat kriterianya.`,
      });
      return;
    }
    if (newPassword !== confirmPassword) {
      popup({ type: 'error', title: 'Konfirmasi Tidak Sama', message: 'Konfirmasi password tidak cocok dengan password baru.' });
      return;
    }
    const session = await supabase.auth.getSession();
    if (!session.data.session?.access_token) {
      popup({ type: 'error', title: 'Sesi Tidak Ditemukan', message: 'Silakan login ulang.' });
      return;
    }
    setSavingPassword(true);
    try {
      const res = await fetch('/api/auth', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${session.data.session.access_token}`,
        },
        body: JSON.stringify({ action: 'change-password', newPassword }),
      });
      const payload = await res.json();
      if (!res.ok) {
        popup({ type: 'error', title: 'Gagal Ganti Password', message: payload.error || 'Coba lagi.' });
        return;
      }
      popup({ type: 'success', title: 'Berhasil', message: 'Password berhasil diperbarui.' });
      setNewPassword('');
      setConfirmPassword('');
    } catch {
      popup({ type: 'error', title: 'Gagal Menghubungi Server', message: 'Coba lagi dalam beberapa saat.' });
    } finally {
      setSavingPassword(false);
    }
  };

  const handleEmailSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newEmail.trim() || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(newEmail.trim())) {
      popup({ type: 'error', title: 'Email Tidak Valid', message: 'Masukkan alamat email yang valid.' });
      return;
    }
    setSavingEmail(true);
    try {
      const { error } = await supabase.auth.updateUser({ email: newEmail.trim() });
      if (error) {
        popup({ type: 'error', title: 'Gagal Ganti Email', message: error.message });
        return;
      }
      popup({
        type: 'success',
        title: 'Email Berhasil Diubah',
        message: 'Periksa inbox untuk link verifikasi email baru (Supabase mengirim email konfirmasi).',
      });
      setNewEmail('');
    } catch {
      popup({ type: 'error', title: 'Gagal Menghubungi Server', message: 'Coba lagi dalam beberapa saat.' });
    } finally {
      setSavingEmail(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
      {/* Profil ringkas akun sendiri */}
      <div style={{ background: 'var(--muted)', borderRadius: 10, padding: 14, display: 'flex', gap: 14, alignItems: 'center' }}>
        <div
          style={{
            width: 48, height: 48, borderRadius: '50%',
            background: 'rgba(255,77,0,0.12)', color: '#ff4d00',
            display: 'grid', placeItems: 'center', fontSize: 18, fontWeight: 800, flexShrink: 0,
          }}
        >
          {displayName.charAt(0).toUpperCase()}
        </div>
        <div style={{ minWidth: 0, flex: 1 }}>
          <div style={{ fontSize: 14, fontWeight: 700, color: 'var(--foreground)' }}>{displayName}</div>
          <div style={{ fontSize: 11.5, color: 'var(--muted-foreground)' }}>
            Email saat ini: <b>{currentEmail || '-'}</b>
          </div>
          <div style={{ fontSize: 11, color: 'var(--muted-foreground)', marginTop: 2 }}>
            Role: <b>{profile?.role || '-'}</b>
            {profile?.site && <> · Site: <b>{profile.site}</b></>}
          </div>
        </div>
      </div>

      {/* Ubah password — kartu expandable */}
      <div style={{ borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => toggle('password')}
          aria-expanded={openSection === 'password'}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
            padding: '12px 14px', background: 'transparent', border: 'none', cursor: 'pointer',
            fontSize: 12.5, fontWeight: 700, color: 'var(--foreground)', textAlign: 'left',
          }}
        >
          <span>Ubah Password</span>
          <ChevronDown size={16} style={{ transform: openSection === 'password' ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease', color: 'var(--muted-foreground)' }} />
        </button>
        {openSection === 'password' && (
          <form
            onSubmit={handlePasswordSubmit}
            style={{ display: 'grid', gap: 10, padding: '0 14px 14px' }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 220px), 1fr))', gap: 10 }}>
              <div style={{ display: 'grid', gap: 4, fontSize: 11 }}>
                <span style={{ color: 'var(--muted-foreground)', fontWeight: 600 }}>Password Baru</span>
                <PasswordInput
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  minLength={8}
                  placeholder={PASSWORD_RULES_PLACEHOLDER}
                  autoComplete="new-password"
                  inputStyle={{ minHeight: 38, padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--background)', color: 'var(--foreground)', fontSize: 12.5 }}
                />
              </div>
              <div style={{ display: 'grid', gap: 4, fontSize: 11 }}>
                <span style={{ color: 'var(--muted-foreground)', fontWeight: 600 }}>Konfirmasi Password Baru</span>
                <PasswordInput
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  minLength={8}
                  placeholder="Ulangi password baru"
                  autoComplete="new-password"
                  inputStyle={{ minHeight: 38, padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--background)', color: 'var(--foreground)', fontSize: 12.5 }}
                />
              </div>
            </div>
            <button
              type="submit"
              disabled={savingPassword}
              style={{
                justifyContent: 'flex-start', padding: '8px 16px', borderRadius: 7, fontSize: 12, fontWeight: 700,
                background: '#ff4d00', color: '#fff', border: 'none', cursor: savingPassword ? 'wait' : 'pointer',
              }}
            >
              {savingPassword ? 'Menyimpan...' : 'Simpan Password'}
            </button>
          </form>
        )}
      </div>

      {/* Ubah email — kartu expandable */}
      <div style={{ borderRadius: 10, border: '1px solid var(--border)', background: 'var(--card)', overflow: 'hidden' }}>
        <button
          type="button"
          onClick={() => toggle('email')}
          aria-expanded={openSection === 'email'}
          style={{
            width: '100%', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10,
            padding: '12px 14px', background: 'transparent', border: 'none', cursor: 'pointer',
            fontSize: 12.5, fontWeight: 700, color: 'var(--foreground)', textAlign: 'left',
          }}
        >
          <span>Ubah Email</span>
          <ChevronDown size={16} style={{ transform: openSection === 'email' ? 'rotate(180deg)' : 'none', transition: 'transform 0.18s ease', color: 'var(--muted-foreground)' }} />
        </button>
        {openSection === 'email' && (
          <form
            onSubmit={handleEmailSubmit}
            style={{ display: 'grid', gap: 10, padding: '0 14px 14px' }}
          >
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(100%, 280px), 1fr))', gap: 10 }}>
              <label style={{ display: 'grid', gap: 4, fontSize: 11 }}>
                <span style={{ color: 'var(--muted-foreground)', fontWeight: 600 }}>Email Baru</span>
                <input
                  type="email"
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="nama@perusahaan.com"
                  autoComplete="off"
                  style={{ minHeight: 38, padding: '8px 10px', border: '1px solid var(--border)', borderRadius: 7, background: 'var(--background)', color: 'var(--foreground)', fontSize: 12.5 }}
                />
              </label>
            </div>
            <p style={{ margin: 0, fontSize: 10.5, color: 'var(--muted-foreground)' }}>
              Supabase akan mengirim email verifikasi ke alamat baru. Email lama tetap dipakai sampai email baru diverifikasi.
            </p>
            <button
              type="submit"
              disabled={savingEmail}
              style={{
                justifyContent: 'flex-start', padding: '8px 16px', borderRadius: 7, fontSize: 12, fontWeight: 700,
                background: 'transparent', color: 'var(--foreground)', border: '1px solid var(--border)', cursor: savingEmail ? 'wait' : 'pointer',
              }}
            >
              {savingEmail ? 'Mengirim...' : 'Simpan Email Baru'}
            </button>
          </form>
        )}
      </div>

      <Popup state={popupState} closePopup={closePopup} />
    </div>
  );
}

