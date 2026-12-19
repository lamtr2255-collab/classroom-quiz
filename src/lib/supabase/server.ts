import 'server-only';
import { cookies } from 'next/headers';
import { createServerClient } from '@supabase/ssr';
import type { SupabaseClient } from '@supabase/supabase-js';
import { parsePublicSupabaseEnv } from '@/lib/env';
import type { Database } from './database.types';

/**
 * Per-request Supabase server client bound to Next.js cookies.
 * Enforces Supabase Auth session & PostgreSQL RLS policies.
 */
export async function createSupabaseServerClient(): Promise<
  SupabaseClient<Database>
> {
  const env = parsePublicSupabaseEnv();
  const cookieStore = await cookies();

  return createServerClient<Database>(
    env.NEXT_PUBLIC_SUPABASE_URL,
    env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll();
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) => {
              cookieStore.set(name, value, options);
            });
          } catch {
            // setAll is a no-op when invoked from a read-only Server Component render.
          }
        },
      },
    }
  );
}
