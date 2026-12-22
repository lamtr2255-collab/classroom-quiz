import fs from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

const PROJECT_ROOT = path.resolve(__dirname, '../..');
const SRC_ROOT = path.join(PROJECT_ROOT, 'src');
const API_ROOT = path.join(SRC_ROOT, 'app', 'api');

function walkFiles(dir: string, matcher = /\.(ts|tsx)$/): string[] {
  if (!fs.existsSync(dir)) return [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  const results: string[] = [];
  for (const entry of entries) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      results.push(...walkFiles(full, matcher));
    } else if (matcher.test(entry.name)) {
      results.push(full);
    }
  }
  return results;
}

function toPosixRel(fullPath: string): string {
  return path.relative(PROJECT_ROOT, fullPath).replace(/\\/g, '/');
}

const PUBLIC_UNAUTHENTICATED_ROUTES = new Set([
  'src/app/api/health/route.ts',
  'src/app/api/auth/login/route.ts',
  'src/app/api/auth/register/route.ts',
  'src/app/api/auth/logout/route.ts',
  'src/app/api/auth/callback/route.ts',
]);

const TEACHER_ONLY_ROUTE_PREFIXES = [
  'src/app/api/questions/',
  'src/app/api/progress/classes/',
  'src/app/api/reports/',
];

const STUDENT_ONLY_ROUTE_PREFIXES = [
  'src/app/api/classes/join/',
  'src/app/api/attempts/',
  'src/app/api/flashcards/',
  'src/app/api/progress/student/',
];

const READ_ONLY_MODULES = [
  'src/modules/student-progress',
  'src/modules/teacher-analytics',
  'src/modules/reports',
];

describe('M10 security & architectural audit', () => {
  const allSrcFiles = walkFiles(SRC_ROOT);
  const allApiRoutes = walkFiles(API_ROOT, /^route\.ts$/);

  it('guards every non-public API route with explicit auth checks', () => {
    expect(allApiRoutes.length).toBeGreaterThanOrEqual(25);
    const unguarded: string[] = [];

    for (const file of allApiRoutes) {
      const rel = toPosixRel(file);
      if (PUBLIC_UNAUTHENTICATED_ROUTES.has(rel)) continue;

      const content = fs.readFileSync(file, 'utf8');
      const hasAuthGuard =
        /\b(requireTeacher|requireStudent|requireAuthenticated)\s*\(/.test(
          content
        );
      if (!hasAuthGuard) {
        unguarded.push(rel);
      }
    }

    expect(unguarded).toEqual([]);
  });

  it('enforces requireTeacher() on all teacher-only API endpoints', () => {
    const violations: string[] = [];

    for (const file of allApiRoutes) {
      const rel = toPosixRel(file);
      const isTeacherOnly = TEACHER_ONLY_ROUTE_PREFIXES.some((prefix) =>
        rel.startsWith(prefix)
      );
      if (!isTeacherOnly) continue;

      const content = fs.readFileSync(file, 'utf8');
      if (!/\brequireTeacher\s*\(/.test(content)) {
        violations.push(rel);
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces requireStudent() on all student-only API endpoints', () => {
    const violations: string[] = [];

    for (const file of allApiRoutes) {
      const rel = toPosixRel(file);
      const isStudentOnly = STUDENT_ONLY_ROUTE_PREFIXES.some((prefix) =>
        rel.startsWith(prefix)
      );
      if (!isStudentOnly) continue;

      const content = fs.readFileSync(file, 'utf8');
      if (!/\brequireStudent\s*\(/.test(content)) {
        violations.push(rel);
      }
    }

    expect(violations).toEqual([]);
  });

  it('forbids dangerouslySetInnerHTML, eval, and new Function across src/', () => {
    const forbidden = [
      { label: 'dangerouslySetInnerHTML', re: /\bdangerouslySetInnerHTML\b/ },
      { label: 'eval()', re: /\beval\s*\(/ },
      { label: 'new Function()', re: /\bnew\s+Function\s*\(/ },
    ];
    const violations: string[] = [];

    for (const file of allSrcFiles) {
      const stripped = fs
        .readFileSync(file, 'utf8')
        .replace(/\/\*[\s\S]*?\*\//g, '')
        .replace(/^\s*\/\/.*$/gm, '');
      for (const rule of forbidden) {
        if (rule.re.test(stripped)) {
          violations.push(`${toPosixRel(file)}: ${rule.label}`);
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('forbids wildcard SELECT * queries on Supabase tables in src/', () => {
    const violations: string[] = [];
    for (const file of allSrcFiles) {
      const content = fs.readFileSync(file, 'utf8');
      if (/\.select\(\s*['"]\*['"]\s*\)/.test(content)) {
        violations.push(toPosixRel(file));
      }
    }
    expect(violations).toEqual([]);
  });

  it('keeps read-only modules (student-progress, teacher-analytics, reports) strictly read-only', () => {
    const writeOps = /\.(insert|update|upsert|delete)\s*\(/;
    const violations: string[] = [];

    for (const modDir of READ_ONLY_MODULES) {
      const files = walkFiles(path.join(PROJECT_ROOT, modDir));
      for (const file of files) {
        const content = fs.readFileSync(file, 'utf8');
        if (writeOps.test(content)) {
          violations.push(toPosixRel(file));
        }
      }
    }

    expect(violations).toEqual([]);
  });

  it('contains zero hardcoded Supabase JWT keys or service secrets in src/ and supabase/', () => {
    const sqlFiles = walkFiles(
      path.join(PROJECT_ROOT, 'supabase'),
      /\.sql$/
    );
    const jwtLike = /eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9\.[A-Za-z0-9_-]{20,}/;
    const violations: string[] = [];

    for (const file of [...allSrcFiles, ...sqlFiles]) {
      const content = fs.readFileSync(file, 'utf8');
      if (jwtLike.test(content)) {
        violations.push(toPosixRel(file));
      }
    }

    expect(violations).toEqual([]);
  });

  it('enforces no-explanation invariant on both TrueFalseEditor and TrueFalseRenderer', () => {
    const tfFiles = [
      path.join(SRC_ROOT, 'components/question-editors/TrueFalseEditor.tsx'),
      path.join(SRC_ROOT, 'components/question-renderers/TrueFalseRenderer.tsx'),
    ];

    for (const file of tfFiles) {
      expect(fs.existsSync(file)).toBe(true);
      const content = fs.readFileSync(file, 'utf8');
      expect(content).not.toMatch(/explanation/i);
      expect(content).not.toMatch(/giải thích/i);
    }
  });

  it('configures mandatory OWASP HTTP security headers in next.config.ts', () => {
    const configContent = fs.readFileSync(
      path.join(PROJECT_ROOT, 'next.config.ts'),
      'utf8'
    );
    expect(configContent).toContain('poweredByHeader: false');
    expect(configContent).toContain('X-Content-Type-Options');
    expect(configContent).toContain('X-Frame-Options');
    expect(configContent).toContain('Referrer-Policy');
    expect(configContent).toContain('Strict-Transport-Security');
    expect(configContent).toContain('Content-Security-Policy');
  });

  it('forbids trusting x-forwarded-host or raw host header overrides in middleware redirects', () => {
    const middlewareContent = fs.readFileSync(
      path.join(SRC_ROOT, 'middleware.ts'),
      'utf8'
    );
    expect(middlewareContent).not.toMatch(/x-forwarded-host/i);
    expect(middlewareContent).not.toMatch(/\.headers\.get\(\s*['"]host['"]\s*\)/i);
    expect(middlewareContent).not.toMatch(/url\.host\s*=/);
  });
});
