import { describe, expect, it } from 'vitest';
import { GET } from '@/app/api/health/route';

describe('GET /api/health (M0)', () => {
  it('returns HTTP 200 with structured status and never exposes secrets', async () => {
    const response = await GET();
    expect(response.status).toBe(200);

    const body = (await response.json()) as Record<string, unknown>;
    expect(body.status).toBe('ok');
    expect(body.service).toBe('classroom-quiz');
    expect(body.module).toBe('M0');
    expect(typeof body.supabaseConfigured).toBe('boolean');
    expect(typeof body.timestamp).toBe('string');

    const serialized = JSON.stringify(body);
    expect(serialized).not.toContain('SERVICE_ROLE');
    expect(serialized).not.toContain('TEACHER_INVITE_CODE');
  });
});
