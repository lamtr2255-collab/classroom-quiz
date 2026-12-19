#!/usr/bin/env node
/**
 * Live HTTP Concurrency Smoke & Security Header Probe (Node 24+, zero deps).
 * Usage:
 *   node tests/load/live-http-load.mjs --url http://127.0.0.1:3000 --concurrency 100
 */
import { performance } from 'node:perf_hooks';

function getArg(flag, fallback) {
  const idx = process.argv.indexOf(flag);
  if (idx !== -1 && process.argv[idx + 1]) return process.argv[idx + 1];
  return fallback;
}

const baseUrl = getArg('--url', 'http://127.0.0.1:3000').replace(/\/+$/, '');
const concurrency = Math.max(1, Number(getArg('--concurrency', '100')) || 100);

function percentile(sorted, p) {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.ceil((p / 100) * sorted.length) - 1)
  );
  return sorted[idx];
}

async function run() {
  const latencies = [];
  let okCount = 0;
  let errorCount = 0;
  let headerSample = null;

  const start = performance.now();
  await Promise.all(
    Array.from({ length: concurrency }, async (_, i) => {
      const t0 = performance.now();
      try {
        const res = await fetch(`${baseUrl}/api/health`, {
          headers: { 'x-load-client': `student-${i + 1}` },
        });
        const elapsed = performance.now() - t0;
        latencies.push(elapsed);
        if (i === 0) {
          headerSample = {
            xContentTypeOptions: res.headers.get('x-content-type-options'),
            xFrameOptions: res.headers.get('x-frame-options'),
            referrerPolicy: res.headers.get('referrer-policy'),
            csp: Boolean(res.headers.get('content-security-policy')),
            xPoweredBy: res.headers.get('x-powered-by'),
          };
        }
        if (res.status === 200) {
          const data = await res.json();
          if (data?.status === 'ok') okCount += 1;
          else errorCount += 1;
        } else {
          errorCount += 1;
        }
      } catch {
        latencies.push(performance.now() - t0);
        errorCount += 1;
      }
    })
  );
  const totalMs = performance.now() - start;
  latencies.sort((a, b) => a - b);

  // Also verify unauthenticated access to protected endpoints is strictly rejected (401/307)
  const unauthTeacherApi = await fetch(`${baseUrl}/api/questions`);
  const unauthStudentApi = await fetch(`${baseUrl}/api/progress/student`);
  const unauthTeacherPage = await fetch(`${baseUrl}/teacher`, {
    redirect: 'manual',
  });

  const report = {
    target: baseUrl,
    concurrency,
    okCount,
    errorCount,
    totalMs: Number(totalMs.toFixed(1)),
    p50Ms: Number(percentile(latencies, 50).toFixed(1)),
    p95Ms: Number(percentile(latencies, 95).toFixed(1)),
    maxMs: Number((latencies[latencies.length - 1] ?? 0).toFixed(1)),
    securityHeaders: headerSample,
    unauthChecks: {
      apiQuestionsStatus: unauthTeacherApi.status,
      apiStudentProgressStatus: unauthStudentApi.status,
      teacherPageRedirectStatus: unauthTeacherPage.status,
      teacherPageLocation: unauthTeacherPage.headers.get('location'),
    },
  };

  console.log(JSON.stringify(report, null, 2));

  const unauthBlocked =
    (unauthTeacherApi.status === 401 || unauthTeacherApi.status === 503) &&
    (unauthStudentApi.status === 401 || unauthStudentApi.status === 503) &&
    unauthTeacherPage.status >= 300 &&
    unauthTeacherPage.status < 400;

  if (errorCount > 0 || !unauthBlocked || headerSample?.xPoweredBy !== null) {
    process.exit(1);
  }
}

run();
