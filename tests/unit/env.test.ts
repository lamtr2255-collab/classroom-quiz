import { describe, expect, it } from 'vitest';
import {
  getPublicAppUrl,
  isSupabaseConfigured,
  parsePublicSupabaseEnv,
  parseServerEnv,
} from '@/lib/env';

const VALID_PUBLIC_ENV = {
  NEXT_PUBLIC_SUPABASE_URL: 'https://demo-project.supabase.co',
  NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.validanonkey',
};

const VALID_SERVER_ENV = {
  ...VALID_PUBLIC_ENV,
  SUPABASE_SERVICE_ROLE_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.validservicekey',
  TEACHER_INVITE_CODE: 'GV-SECRET-2026',
};

describe('env validation (M0)', () => {
  it('parses valid public Supabase env', () => {
    const parsed = parsePublicSupabaseEnv(VALID_PUBLIC_ENV);
    expect(parsed.NEXT_PUBLIC_SUPABASE_URL).toBe(VALID_PUBLIC_ENV.NEXT_PUBLIC_SUPABASE_URL);
    expect(parsed.NEXT_PUBLIC_SUPABASE_ANON_KEY).toBe(
      VALID_PUBLIC_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY
    );
  });

  it('rejects invalid Supabase URL or missing anon key', () => {
    expect(() =>
      parsePublicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: 'not-a-url',
        NEXT_PUBLIC_SUPABASE_ANON_KEY: VALID_PUBLIC_ENV.NEXT_PUBLIC_SUPABASE_ANON_KEY,
      })
    ).toThrow();

    expect(() =>
      parsePublicSupabaseEnv({
        NEXT_PUBLIC_SUPABASE_URL: VALID_PUBLIC_ENV.NEXT_PUBLIC_SUPABASE_URL,
        NEXT_PUBLIC_SUPABASE_ANON_KEY: 'short',
      })
    ).toThrow();
  });

  it('parses valid server env and rejects weak teacher invite code', () => {
    const parsed = parseServerEnv(VALID_SERVER_ENV);
    expect(parsed.TEACHER_INVITE_CODE).toBe('GV-SECRET-2026');

    expect(() =>
      parseServerEnv({
        ...VALID_SERVER_ENV,
        TEACHER_INVITE_CODE: '1234',
      })
    ).toThrow();
  });

  it('reports Supabase configuration status without throwing', () => {
    expect(isSupabaseConfigured({})).toBe(false);
    expect(isSupabaseConfigured(VALID_PUBLIC_ENV)).toBe(true);
  });

  it('normalizes public app URL and falls back to localhost', () => {
    expect(getPublicAppUrl({})).toBe('http://localhost:3000');
    expect(getPublicAppUrl({ NEXT_PUBLIC_APP_URL: 'https://quiz.example.com///' })).toBe(
      'https://quiz.example.com'
    );
    expect(getPublicAppUrl({ NEXT_PUBLIC_APP_URL: 'bad-url' })).toBe(
      'http://localhost:3000'
    );
  });
});
