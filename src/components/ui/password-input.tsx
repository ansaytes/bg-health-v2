'use client';

import { useState, type CSSProperties, type InputHTMLAttributes } from 'react';
import { Eye, EyeOff } from 'lucide-react';

/**
 * Kolom password dengan tombol mata (tampilkan/sembunyikan).
 *
 * Satu komponen bersama untuk alur login, register, ganti password, dsb.,
 * supaya perilaku + a11y konsisten di seluruh aplikasi. Tombol memakai kelas
 * `password-toggle-btn` (styles di globals.css) dan hanya muncul di dalam
 * wrapper relative, jadi aman dipakai di input yang memakai inline style
 * maupun kelas CSS.
 */
export interface PasswordInputProps extends Omit<InputHTMLAttributes<HTMLInputElement>, 'type'> {
  /** Style untuk elemen input (dipakai saat tidak ada `className` penuh). */
  inputStyle?: CSSProperties;
  /** Label tombol, default mengikuti kondisi tampil. */
  visibleLabel?: string;
  hiddenLabel?: string;
}

export default function PasswordInput({
  inputStyle,
  visibleLabel = 'Sembunyikan sandi',
  hiddenLabel = 'Tampilkan sandi',
  style,
  className,
  ...rest
}: PasswordInputProps) {
  const [show, setShow] = useState(false);

  return (
    <div style={{ position: 'relative', ...style }}>
      <input
        {...rest}
        type={show ? 'text' : 'password'}
        className={className}
        // paddingRight 40 agar teks tidak tertutup tombol mata di sisi kanan.
        style={{ ...inputStyle, paddingRight: 40 }}
      />
      <button
        type="button"
        onClick={() => setShow((s) => !s)}
        className="password-toggle-btn"
        aria-label={show ? visibleLabel : hiddenLabel}
        aria-pressed={show}
        tabIndex={0}
      >
        {show ? <EyeOff size={16} /> : <Eye size={16} />}
      </button>
    </div>
  );
}
