import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const SRC_ROOT = path.resolve(__dirname, '../../src');

function walkFiles(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full));
    } else if (/\.(ts|tsx)$/.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

describe('architecture boundary guardrails (agent.md Section 3 & 4)', () => {
  it('forbids client components from importing admin client or server secrets', () => {
    const files = walkFiles(SRC_ROOT);
    const violations: string[] = [];

    for (const file of files) {
      const content = fs.readFileSync(file, 'utf8');
      const isClient = /^['"]use client['"];?/m.test(content);
      if (!isClient) continue;

      if (
        content.includes('supabase/admin') ||
        content.includes('SUPABASE_SERVICE_ROLE_KEY') ||
        content.includes('TEACHER_INVITE_CODE')
      ) {
        violations.push(path.relative(SRC_ROOT, file));
      }
    }

    expect(violations).toEqual([]);
  });

  it('guards admin and server supabase clients with server-only import', () => {
    const adminContent = fs.readFileSync(
      path.join(SRC_ROOT, 'lib/supabase/admin.ts'),
      'utf8'
    );
    const serverContent = fs.readFileSync(
      path.join(SRC_ROOT, 'lib/supabase/server.ts'),
      'utf8'
    );

    expect(adminContent).toContain("import 'server-only';");
    expect(serverContent).toContain("import 'server-only';");
  });
});
