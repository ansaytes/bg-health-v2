// change-password action extracted from src/app/api/auth/route.ts.
import { NextRequest, NextResponse } from 'next/server';
import type { SupabaseClient } from '@supabase/supabase-js';

export const MIN_PASSWORD_LENGTH = 8;

/**
 * Kebijakan password: minimal 8 karakter, mengandung huruf kecil, huruf besar,
 * angka, dan karakter khusus (mis. .!@#$%). Digunakan bersama di semua alur
 * register / ganti password agar satu sumber kebenaran.
 */
export const PASSWORD_POLICY = {
  minLength: MIN_PASSWORD_LENGTH,
  requireLowercase: true,
  requireUppercase: true,
  requireDigit: true,
  requireSpecial: true,
  specialCharRegex: /[^A-Za-z0-9]/,
} as const;

export function validatePasswordPolicy(
  password: string,
  policy: typeof PASSWORD_POLICY = PASSWORD_POLICY,
): string[] {
  const issues: string[] = [];
  if (password.length < policy.minLength) {
    issues.push(`minimal ${policy.minLength} karakter`);
  }
  if (policy.requireLowercase && !/[a-z]/.test(password)) issues.push('huruf kecil');
  if (policy.requireUppercase && !/[A-Z]/.test(password)) issues.push('huruf besar');
  if (policy.requireDigit && !/\d/.test(password)) issues.push('angka');
  if (policy.requireSpecial && !policy.specialCharRegex.test(password)) issues.push('karakter khusus (mis. .!@#$%)');
  return issues;
}

export const PASSWORD_RULES_PLACEHOLDER =
  `Min. ${PASSWORD_POLICY.minLength} karakter, wajib huruf kecil + huruf besar + angka + 1 karakter khusus (.!@#$%)`;

export async function handleChangePassword(
  req: NextRequest,
  body: Record<string, unknown>,
  ctx: { supabaseAdmin: SupabaseClient; supabaseServiceKey: string },
): Promise<NextResponse> {
  const accessToken = req.headers.get('authorization')?.replace('Bearer ', '') || req.cookies.get('sb-access-token')?.value;
  if (!accessToken || !ctx.supabaseServiceKey) {
    return NextResponse.json({ error: 'Sesi atau konfigurasi autentikasi tidak tersedia' }, { status: 401 });
  }
  const { data: { user }, error: userError } = await ctx.supabaseAdmin.auth.getUser(accessToken);
  if (userError || !user) return NextResponse.json({ error: 'Sesi tidak valid. Silakan masuk kembali.' }, { status: 401 });
  const newPassword = String(body.newPassword ?? '');
  const issues = validatePasswordPolicy(newPassword);
  if (issues.length > 0) {
    return NextResponse.json({ error: `Password baru belum memenuhi syarat: butuh ${issues.join(', ')}.` }, { status: 400 });
  }
  const { error: updateError } = await ctx.supabaseAdmin.auth.admin.updateUserById(user.id, {
    password: newPassword,
    app_metadata: { ...user.app_metadata, must_change_password: false },
  });
  if (updateError) {
    console.error('Required password update failed:', updateError);
    return NextResponse.json({ error: 'Gagal memperbarui password' }, { status: 500 });
  }
  return NextResponse.json({ success: true });
}
