/**
 * Fast pre-merge verification for integration branches.
 * `bun run verify:fast [--base origin/dev] [--build] [--full-typecheck] [--json]`
 *
 * Runs in parallel (cap 4): API health, headless root render,
 * format, lint, scoped typecheck (changed TS/TSX vs --base, imports
 * pull the graph; --full-typecheck for the whole project), unit
 * tests, and initial bundle size vs PERF_BUDGET (existing dist/,
 * or build first with --build). Prints pass/fail/skip with timings
 * and exact failure excerpts; exit 1 if anything failed.
 * Full gate remains `bun run verify`.
 */
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { gzipSync } from 'node:zlib';
import { resolveChromeBin } from './chrome-bin';
import { PERF_BUDGET } from './perf-budget';

const root = path.resolve(import.meta.dir, '..');
const argv = process.argv.slice(2);
const argValue = (name: string, fallback: string) => {
  const i = argv.indexOf(name);
  return i >= 0 && argv[i + 1] ? argv[i + 1] : fallback;
};
const base = argValue('--base', 'origin/dev');
const url = argValue('--url', process.env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173');
const json = argv.includes('--json');

type Status = 'pass' | 'fail' | 'skip';
interface Result {
  name: string;
  status: Status;
  secs: number;
  detail: string;
  failures: string[];
}

async function spawn(cmd: string[], timeoutMs: number): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn(cmd, { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const timer = setTimeout(() => proc.kill(), timeoutMs);
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  clearTimeout(timer);
  return { code, out: `${out}\n${err}` };
}

function failureLines(out: string, limit = 25): string[] {
  const lines = out.trim().split('\n');
  const hits = lines.filter((l) =>
    /error TS\d+|\(fail\)|^FAIL|✗|×|lint\/|format|organizeImports/.test(l),
  );
  return [...hits.slice(0, limit), ...(hits.length ? [] : lines.slice(-10))];
}

async function check(
  name: string,
  fn: () => Promise<{ status: Status; detail: string; failures?: string[] }>,
): Promise<Result> {
  const started = Date.now();
  try {
    const r = await fn();
    return {
      name,
      status: r.status,
      secs: (Date.now() - started) / 1000,
      detail: r.detail,
      failures: r.failures ?? [],
    };
  } catch (e) {
    return {
      name,
      status: 'fail',
      secs: (Date.now() - started) / 1000,
      detail: String(e),
      failures: [],
    };
  }
}

const cmdCheck =
  (cmd: string[], timeoutMs: number, detail: (out: string) => string = () => '') =>
  async () => {
    const { code, out } = await spawn(cmd, timeoutMs);
    return code === 0
      ? { status: 'pass' as Status, detail: detail(out) }
      : {
          status: 'fail' as Status,
          detail: `exit ${code} ${detail(out)}`.trim(),
          failures: failureLines(out),
        };
  };

async function changedTsFiles(): Promise<string[]> {
  const { out } = await spawn(['git', 'diff', '--name-only', `${base}...HEAD`], 30_000);
  const { out: dirty } = await spawn(['git', 'status', '--porcelain'], 30_000);
  const files = new Set([...out.split('\n'), ...dirty.split('\n').map((l) => l.slice(3))]);
  return [...files].filter((f) => /\.(ts|tsx)$/.test(f) && existsSync(path.join(root, f)));
}

const checks: [string, () => Promise<{ status: Status; detail: string; failures?: string[] }>][] = [
  [
    'health',
    async () => {
      const res = await fetch(`${url}/api/health`, {
        signal: AbortSignal.timeout(10_000),
      });
      const body = await res.text();
      return res.ok && body.includes('"ok":true')
        ? { status: 'pass', detail: `${url}/api/health ${body.trim()}` }
        : { status: 'fail', detail: `HTTP ${res.status} ${body.trim()}` };
    },
  ],
  [
    'headless-root',
    async () => {
      const chrome = resolveChromeBin();
      if (!chrome) return { status: 'skip', detail: 'no chrome-headless-shell found' };
      const { code, out } = await spawn(
        [
          chrome,
          '--headless',
          '--no-sandbox',
          '--disable-gpu',
          '--virtual-time-budget=10000',
          '--dump-dom',
          `${url}/`,
        ],
        60_000,
      );
      const text = out
        .replace(/<[^>]+>/g, ' ')
        .replace(/\s+/g, ' ')
        .trim();
      return code === 0 && text.length > 200
        ? { status: 'pass', detail: `DOM text ${text.length} chars, starts: ${text.slice(0, 80)}` }
        : {
            status: 'fail',
            detail: `exit ${code}, DOM text ${text.length} chars (blank root?)`,
            failures: failureLines(out, 10),
          };
    },
  ],
  ['format', cmdCheck(['bun', 'x', 'biome', 'format', '.'], 120_000)],
  ['lint', cmdCheck(['bun', 'x', 'biome', 'lint', '.'], 120_000)],
  [
    'typecheck-scoped',
    async () => {
      if (argv.includes('--full-typecheck')) {
        return cmdCheck(['bun', 'x', 'tsc', '--noEmit'], 600_000, () => 'full project')();
      }
      const files = await changedTsFiles();
      if (files.length === 0) {
        return { status: 'skip', detail: `no changed TS/TSX vs ${base}` };
      }
      const cfg = path.join(tmpdir(), `dockflow-verify-fast-${process.pid}.json`);
      writeFileSync(
        cfg,
        JSON.stringify({
          extends: path.join(root, 'tsconfig.json'),
          files: files.map((f) => path.join(root, f)),
          include: [],
        }),
      );
      return cmdCheck(
        ['bun', 'x', 'tsc', '--noEmit', '-p', cfg],
        300_000,
        () => `${files.length} changed file(s) vs ${base}`,
      )();
    },
  ],
  [
    'unit',
    cmdCheck(['bun', 'test', 'tests/unit'], 300_000, (out) => {
      const pass = out.match(/(\d+) pass/)?.[1];
      const fail = out.match(/(\d+) fail/)?.[1];
      return pass ? `${pass} pass / ${fail ?? '?'} fail` : '';
    }),
  ],
  [
    'bundle',
    async () => {
      if (argv.includes('--build')) {
        const built = await spawn(['bun', 'run', 'build'], 600_000);
        if (built.code !== 0) {
          return {
            status: 'fail',
            detail: `build exit ${built.code}`,
            failures: failureLines(built.out),
          };
        }
      }
      const index = path.join(root, 'dist/index.html');
      if (!existsSync(index)) {
        return { status: 'skip', detail: 'no dist/ (pass --build to build first)' };
      }
      const html = readFileSync(index, 'utf8');
      const assets = [...html.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)].map((m) =>
        m[1]!.replace(/^\//, ''),
      );
      let js = 0;
      let jsGz = 0;
      let css = 0;
      let cssGz = 0;
      for (const asset of assets) {
        const file = path.join(root, 'dist', asset);
        if (!existsSync(file)) continue;
        const bytes = readFileSync(file);
        const gz = gzipSync(bytes).length;
        if (asset.endsWith('.js')) {
          js += statSync(file).size;
          jsGz += gz;
        } else {
          css += statSync(file).size;
          cssGz += gz;
        }
      }
      const over = [
        js > PERF_BUDGET.initialJsBytes && `JS ${js}>${PERF_BUDGET.initialJsBytes}`,
        jsGz > PERF_BUDGET.initialJsGzipBytes && `JS gz ${jsGz}>${PERF_BUDGET.initialJsGzipBytes}`,
        css > PERF_BUDGET.initialCssBytes && `CSS ${css}>${PERF_BUDGET.initialCssBytes}`,
        cssGz > PERF_BUDGET.initialCssGzipBytes &&
          `CSS gz ${cssGz}>${PERF_BUDGET.initialCssGzipBytes}`,
      ].filter(Boolean) as string[];
      const detail = `initial JS ${js}B (${jsGz} gz), CSS ${css}B (${cssGz} gz)`;
      return over.length
        ? { status: 'fail', detail: `${detail}; over budget: ${over.join(', ')}` }
        : { status: 'pass', detail };
    },
  ],
];

// Parallel with a cap so typecheck/unit don't starve health/headless.
const results: Result[] = [];
let next = 0;
await Promise.all(
  Array.from({ length: 4 }, async () => {
    while (next < checks.length) {
      const [name, fn] = checks[next++]!;
      results.push(await check(name, fn));
    }
  }),
);
results.sort(
  (a, b) => checks.findIndex(([n]) => n === a.name) - checks.findIndex(([n]) => n === b.name),
);

const failed = results.filter((r) => r.status === 'fail');
if (json) {
  console.log(JSON.stringify({ base, url, results }, null, 2));
} else {
  for (const r of results) {
    const mark = { pass: '✓', fail: '✗', skip: '–' }[r.status];
    console.log(`${mark} ${r.name} ${r.secs.toFixed(1)}s${r.detail ? ` — ${r.detail}` : ''}`);
    for (const line of r.failures) console.log(`    ${line}`);
  }
  console.log(
    `verify-fast: ${results.filter((r) => r.status === 'pass').length} pass, ${failed.length} fail, ${results.filter((r) => r.status === 'skip').length} skip`,
  );
}
process.exit(failed.length ? 1 : 0);
