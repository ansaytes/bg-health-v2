import { integrationAdminClient } from './integration-settings';

export type LegalitasScope = 'medis_klinis' | 'higiene_hra' | 'p3k_darurat';

export interface LegalitasCheckResult {
  allowed: boolean;
  reason: 'superuser' | 'role_non_admin' | 'unlinked_warning' | 'valid' | 'expired' | 'forbidden_scope';
  message?: string;
  warning?: string;
}

const MEDIS_PERAN = new Set(['Dokter Perusahaan', 'Paramedik']);
const HIGIENE_PERAN = new Set([
  'Ahli K3 / Higiene Industri',
  'Petugas Pengukur Lingkungan Kerja',
]);
const P3K_PERAN = new Set(['Petugas P3K']);

export function peranAllowsScope(peran: string, scope: LegalitasScope): boolean {
  if (MEDIS_PERAN.has(peran)) {
    return scope === 'medis_klinis' || scope === 'higiene_hra' || scope === 'p3k_darurat';
  }
  if (HIGIENE_PERAN.has(peran)) {
    return scope === 'higiene_hra' || scope === 'p3k_darurat';
  }
  if (P3K_PERAN.has(peran)) {
    return scope === 'p3k_darurat';
  }
  return false;
}

export async function checkUserLegalitas(
  userId: string,
  role: string,
  scope: LegalitasScope,
): Promise<LegalitasCheckResult> {
  if (role === 'superuser') {
    return { allowed: true, reason: 'superuser' };
  }
  if (role !== 'administrator') {
    return { allowed: true, reason: 'role_non_admin' };
  }

  try {
    const db = integrationAdminClient();
    const { data, error } = await db
      .from('personel_legalitas')
      .select('peran, jenis_sertifikat, tanggal_berlaku, aktif')
      .eq('user_id', userId)
      .eq('aktif', true);

    if (error || !data || data.length === 0) {
      return {
        allowed: true,
        reason: 'unlinked_warning',
        warning: 'Akun Administrator belum ditautkan ke register Legalitas Personel.',
      };
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    const matchingRows = data.filter((r) => peranAllowsScope(String(r.peran || ''), scope));

    if (matchingRows.length === 0) {
      return {
        allowed: false,
        reason: 'forbidden_scope',
        message:
          'Akses ditolak: peran legalitas Anda tidak memiliki kewenangan pada modul ini.',
      };
    }

    const hasValid = matchingRows.some(
      (r) => String(r.tanggal_berlaku || '').slice(0, 10) >= todayStr,
    );

    if (!hasValid) {
      return {
        allowed: false,
        reason: 'expired',
        message:
          'Sertifikat legalitas Anda telah kedaluwarsa. Perbarui masa berlaku di Pengaturan > Legalitas Personel.',
      };
    }

    return { allowed: true, reason: 'valid' };
  } catch {
    return { allowed: true, reason: 'unlinked_warning' };
  }
}
