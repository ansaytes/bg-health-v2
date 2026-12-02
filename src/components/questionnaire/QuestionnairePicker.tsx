'use client';

// Pemilih instrumen kuesioner, dibuka dari CTA pada Home. Pengguna memilih
// satu instrumen, lalu diarahkan ke halaman kuesioner terkait untuk verifikasi
// One-Time Token (NIK + tanggal lahir, 30 menit).
import Link from 'next/link';
import { AnimatePresence, motion } from 'framer-motion';
import { X, ArrowRight } from 'lucide-react';

export const QUESTIONNAIRE_OPTIONS = [
  {
    href: '/kuesioner/gangguan-tidur',
    title: 'Gangguan Tidur',
    subtitle: 'Epworth Sleepiness Scale (8 pertanyaan)',
    waktu: '± 2 menit',
  },
  {
    href: '/kuesioner/kesehatan-mental',
    title: 'Kesehatan Mental',
    subtitle: 'SRQ-20 dan DASS-21',
    waktu: '± 5 menit',
  },
  {
    href: '/kuesioner/psikologi-lingkungan',
    title: 'Psikologi Lingkungan Kerja',
    subtitle: 'Survei Diagnosis Stres (30 pertanyaan)',
    waktu: '± 5 menit',
  },
] as const;

export default function QuestionnairePicker({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <AnimatePresence>
      {open && (
        <motion.div
          className="login-overlay"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={(e) => { if (e.target === e.currentTarget) onClose(); }}
        >
          <motion.div
            className="login-card questionnaire-picker-card"
            initial={{ opacity: 0, scale: 0.95, y: 16 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.95, y: 16 }}
            transition={{ type: 'spring', stiffness: 450, damping: 32 }}
            role="dialog"
            aria-modal="true"
            aria-label="Pilih kuesioner"
          >
            {/* macOS window title bar */}
            <div className="login-card-header">
              <div style={{ width: 28 }} />
              <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--foreground)', letterSpacing: '-0.01em', textAlign: 'center' }}>
                Pilih Kuesioner
              </span>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup dialog"
                title="Tutup"
                style={{
                  width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
                  borderRadius: 6, border: 'none', background: 'transparent', color: 'var(--muted-foreground)',
                  cursor: 'pointer', padding: 0, transition: 'background 0.15s ease, color 0.15s ease',
                }}
              >
                <X size={15} />
              </button>
            </div>

            <div className="login-card-body" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <p style={{ margin: 0, fontSize: 11.5, color: 'var(--muted-foreground)', lineHeight: 1.5 }}>
                Setiap instrumen diisi untuk diri sendiri. Setelah memilih, anda akan diminta
                memverifikasi identitas (NIK + tanggal lahir) tanpa perlu login.
              </p>

              {QUESTIONNAIRE_OPTIONS.map((item) => (
                <Link
                  key={item.href}
                  href={item.href}
                  className="questionnaire-option"
                  onClick={onClose}
                >
                  <div className="questionnaire-option-content">
                    <div className="questionnaire-option-title">{item.title}</div>
                    <div className="questionnaire-option-subtitle">{item.subtitle}</div>
                  </div>
                  <span className="questionnaire-option-time">{item.waktu}</span>
                  <ArrowRight size={15} className="questionnaire-option-arrow" aria-hidden="true" />
                </Link>
              ))}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
