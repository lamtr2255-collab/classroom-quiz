import { z } from 'zod';

const publicSupabaseEnvSchema = z.object({
  NEXT_PUBLIC_SUPABASE_URL: z
    .string()
    .url('NEXT_PUBLIC_SUPABASE_URL phải là URL hợp lệ (https://...)'),
  NEXT_PUBLIC_SUPABASE_ANON_KEY: z
    .string()
    .min(20, 'NEXT_PUBLIC_SUPABASE_ANON_KEY không hợp lệ hoặc bị trống'),
});

const serverSecretsEnvSchema = z.object({
  SUPABASE_SERVICE_ROLE_KEY: z
    .string()
    .min(20, 'SUPABASE_SERVICE_ROLE_KEY không hợp lệ hoặc bị trống'),
  TEACHER_INVITE_CODE: z
    .string()
    .min(8, 'TEACHER_INVITE_CODE phải có tối thiểu 8 ký tự'),
});

export type PublicSupabaseEnv = z.infer<typeof publicSupabaseEnvSchema>;
export type ServerEnv = PublicSupabaseEnv & z.infer<typeof serverSecretsEnvSchema>;

export function parsePublicSupabaseEnv(
  source: Record<string, string | undefined> = process.env
): PublicSupabaseEnv {
  return publicSupabaseEnvSchema.parse({
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: source.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  });
}

export function parseServerEnv(
  source: Record<string, string | undefined> = process.env
): ServerEnv {
  const pub = parsePublicSupabaseEnv(source);
  const secrets = serverSecretsEnvSchema.parse({
    SUPABASE_SERVICE_ROLE_KEY: source.SUPABASE_SERVICE_ROLE_KEY,
    TEACHER_INVITE_CODE: source.TEACHER_INVITE_CODE,
  });
  return { ...pub, ...secrets };
}

export function isSupabaseConfigured(
  source: Record<string, string | undefined> = process.env
): boolean {
  return publicSupabaseEnvSchema.safeParse({
    NEXT_PUBLIC_SUPABASE_URL: source.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: source.NEXT_PUBLIC_SUPABASE_ANON_KEY,
  }).success;
}

export function getPublicAppUrl(
  source: Record<string, string | undefined> = process.env
): string {
  const candidate = source.NEXT_PUBLIC_APP_URL;
  if (candidate && z.string().url().safeParse(candidate).success) {
    return candidate.replace(/\/+$/, '');
  }
  return 'http://localhost:3000';
}
