import 'server-only';
import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import { parseServerEnv } from '@/lib/env';
import type { Database } from './database.types';

/**
 * Privileged server-only Supabase admin client (bypasses RLS).
 * MUST ONLY be used inside verified server Route Handlers & Domain Services
 * (e.g. server-side grading, teacher invite registration, atomic RPC calls).
 */
export function createSupabaseAdminClient(): SupabaseClient<Database> {
  const env = parseServerEnv();

  return createClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.SUPABASE_SERVICE_ROLE_KEY,
    {
      auth: {
        autoRefreshToken: false,
        persistSession: false,
      },
    }
  );
}
