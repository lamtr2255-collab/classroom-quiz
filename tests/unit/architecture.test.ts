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

  it('keeps pure core modules (grading, flashcard-srs) free of Next/React/Supabase/lib imports', () => {
    const pureDirs = ['modules/grading', 'modules/flashcard-srs'];
    const forbidden = [
      /from\s+['"]next(?:\/[^'"]*)?['"]/,
      /from\s+['"]react(?:\/[^'"]*)?['"]/,
      /from\s+['"]@supabase\/[^'"]+['"]/,
      /from\s+['"]@\/lib\/[^'"]+['"]/,
      /from\s+['"]@\/modules\/[^'"]+['"]/,
    ];
    const violations: string[] = [];

    for (const relDir of pureDirs) {
      const files = walkFiles(path.join(SRC_ROOT, relDir));
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        for (const pattern of forbidden) {
          if (pattern.test(content)) {
            violations.push(`${path.relative(SRC_ROOT, file)} matched ${pattern}`);
          }
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('forbids cross-module deep imports bypassing public index.ts barrels', () => {
    const files = walkFiles(SRC_ROOT);
    const deepModuleImport = /from\s+['"]@\/modules\/([^/'"]+)\/([^'"]+)['"]/g;
    const violations: string[] = [];

    for (const file of files) {
      const rel = path.relative(SRC_ROOT, file).replace(/\\/g, '/');
      const ownModuleMatch = rel.match(/^modules\/([^/]+)\//);
      const ownModule = ownModuleMatch ? ownModuleMatch[1] : null;
      const content = fs.readFileSync(file, 'utf8');

      for (const match of content.matchAll(deepModuleImport)) {
        const targetModule = match[1];
        if (targetModule && targetModule !== ownModule) {
          violations.push(`${rel} -> @/modules/${targetModule}/${match[2]}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });
});
