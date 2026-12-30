import { describe, expect, test } from 'bun:test';
import { mkdirSync, mkdtempSync, readFileSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { acquireIntegrationLock } from '../../scripts/acquire-integration-lock';
import { isAppendOnlyPath } from '../../scripts/is-append-only-path';
import { isRuleResolvedConflictPath } from '../../scripts/is-rule-resolved-conflict-path';
import { prLandingRefusal } from '../../scripts/pr-landing-refusal';
import { resolveConflict } from '../../scripts/resolve-conflict';

const scripts = path.resolve(import.meta.dir, '../../scripts');

describe('landing conflict resolution: 3-way, union only for named append-only files', () => {
  test('append-only allowlist is exactly the requests log and whats-new parts', () => {
    expect(isAppendOnlyPath('.agents/notes/requests/2026-12-29.md')).toBe(true);
    expect(isAppendOnlyPath('packages/client/src/lib/help/whats-new/part-01.ts')).toBe(true);
    expect(isAppendOnlyPath('.agents/notes/requests/README.md')).toBe(false);
    expect(isAppendOnlyPath('packages/client/src/lib/help/whats-new.ts')).toBe(false);
    expect(isAppendOnlyPath('docs/CHANGELOG.md')).toBe(false);
    expect(isAppendOnlyPath('settings.yaml')).toBe(false);
    expect(isAppendOnlyPath('packages/client/src/lib/registry.ts')).toBe(false);
  });

  test('code merges 3-way: non-overlapping hunks combine, repeated lines survive', () => {
    const base = 'if (a) {\n  f();\n}\nif (b) {\n  g();\n}\n';
    const result = resolveConflict(
      'src/x.ts',
      base,
      base.replace('f()', 'f(1)'),
      base.replace('g()', 'g(2)'),
    );
    expect(result).toEqual({
      kind: 'resolved',
      via: '3-way merge',
      text: 'if (a) {\n  f(1);\n}\nif (b) {\n  g(2);\n}\n',
    });
  });

  test('conflicting code, YAML and Markdown stay conflicts, never fused', () => {
    for (const file of ['src/x.ts', 'settings.yaml', 'docs/guide.md', 'src/registry.ts']) {
      const result = resolveConflict(file, 'value: base\n', 'value: ours\n', 'value: theirs\n');
      expect(result.kind).toBe('conflict');
    }
  });

  test('requests log union keeps both appended entries', () => {
    const base = '# 2026-12-29\n\n## 00:00 CET\n\n> first\n';
    const result = resolveConflict(
      '.agents/notes/requests/2026-12-29.md',
      base,
      `${base}\n## 01:00 CET\n\n> ours\n`,
      `${base}\n## 02:00 CET\n\n> theirs\n`,
    );
    expect(result.kind).toBe('resolved');
    if (result.kind === 'resolved') {
      expect(result.via).toBe('append-only union');
      expect(result.text).toContain('> ours');
      expect(result.text).toContain('> theirs');
      expect(result.text.match(/> first/g)).toHaveLength(1);
    }
  });

  test('append-only union refuses a side that edited existing lines', () => {
    const base = '# 2026-12-29\n\n> first\n';
    const result = resolveConflict(
      '.agents/notes/requests/2026-12-29.md',
      base,
      '# 2026-12-29\n\n> rewritten\n\n> ours\n',
      `${base}\n> theirs\n`,
    );
    expect(result).toEqual({
      kind: 'conflict',
      reason:
        '.agents/notes/requests/2026-12-29.md is append-only, but a side edited or deleted existing lines; union refused',
    });
  });

  test("what's-new parts union both prepended entries with structure intact", () => {
    const entry = (title: string) => `  {\n    title: '${title}',\n  },\n`;
    const base = `export const WHATS_NEW_PART = [\n${entry('base')}];\n`;
    const result = resolveConflict(
      'packages/client/src/lib/help/whats-new/part-01.ts',
      base,
      `export const WHATS_NEW_PART = [\n${entry('ours')}${entry('base')}];\n`,
      `export const WHATS_NEW_PART = [\n${entry('theirs')}${entry('base')}];\n`,
    );
    expect(result.kind).toBe('resolved');
    if (result.kind === 'resolved') {
      expect(result.text).toContain("title: 'ours'");
      expect(result.text).toContain("title: 'theirs'");
      expect(result.text.match(/title: 'base'/g)).toHaveLength(1);
      expect(result.text.match(/^ {2}\},$/gm)).toHaveLength(3);
    }
  });

  test('JSON merges structurally; same-value and array conflicts stay conflicts', () => {
    const merged = resolveConflict(
      'en.json',
      '{"a":{"x":"1"},"keep":true}',
      '{"a":{"x":"1","y":"ours"},"keep":true}',
      '{"a":{"x":"1","z":"theirs"},"keep":true,"extra":1}',
    );
    expect(merged.kind).toBe('resolved');
    if (merged.kind === 'resolved') {
      expect(JSON.parse(merged.text)).toEqual({
        a: { x: '1', y: 'ours', z: 'theirs' },
        keep: true,
        extra: 1,
      });
    }
    expect(resolveConflict('en.json', '{"a":1}', '{"a":2}', '{"a":3}').kind).toBe('conflict');
    expect(resolveConflict('en.json', '{"a":[1]}', '{"a":[1,2]}', '{"a":[1,3]}').kind).toBe(
      'conflict',
    );
    expect(resolveConflict('en.json', '{"a":1}', '{"a":1,', '{"a":2}').kind).toBe('conflict');
    // Key deleted on one side, untouched on the other: deletion wins.
    const deleted = resolveConflict('en.json', '{"a":1,"b":2}', '{"a":1}', '{"a":1,"b":2}');
    expect(deleted.kind).toBe('resolved');
    if (deleted.kind === 'resolved') expect(JSON.parse(deleted.text)).toEqual({ a: 1 });
  });

  test('PLAN merges by item through the table merge', () => {
    const header =
      '## TODO\n\n| Item | Priority | Active | Branch | Files | Status/counts |\n|---|---|---|---|---|---|\n';
    const row = (n: number, item: string) => `| ${n}. ${item} | P1 | no | — | — | open |\n`;
    const result = resolveConflict(
      '.agents/PLAN.md',
      `${header}${row(1, 'Alpha')}`,
      `${header}${row(1, 'Alpha')}${row(2, 'Beta')}`,
      `${header}${row(1, 'Alpha')}${row(2, 'Gamma')}`,
    );
    expect(result.kind).toBe('resolved');
    if (result.kind === 'resolved') {
      expect(result.via).toBe('PLAN table merge');
      expect(result.text).toContain('Beta');
      expect(result.text).toContain('Gamma');
    }
  });

  test('integration lock: fresh pid-less lock is a starting owner, old one is stealable', () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-lock-test-'));
    const lock = path.join(dir, 'integration.lock');
    const previous = process.env.DOCKFLOW_LAND_LOCK;
    process.env.DOCKFLOW_LAND_LOCK = lock;
    try {
      mkdirSync(lock);
      expect(acquireIntegrationLock()).toBeNull();
      const longAgo = new Date(Date.now() - 60_000);
      utimesSync(lock, longAgo, longAgo);
      const release = acquireIntegrationLock();
      expect(release).not.toBeNull();
      release!();
      const again = acquireIntegrationLock();
      expect(again).not.toBeNull();
      again!();
    } finally {
      if (previous === undefined) delete process.env.DOCKFLOW_LAND_LOCK;
      else process.env.DOCKFLOW_LAND_LOCK = previous;
      rmSync(dir, { recursive: true, force: true });
    }
  });

  test('PR-landing arguments are refused with the route that applies', () => {
    expect(prLandingRefusal(['--base', 'dev'])).toBeNull();
    expect(prLandingRefusal([])).toBeNull();
    expect(prLandingRefusal(['--base', 'main'])).toContain('promotion-only');
    expect(prLandingRefusal(['--pr', '7'])).toContain('serial integrator direct-push');
    expect(prLandingRefusal(['--batches', '2'])).toContain('never auto-merged');
    expect(prLandingRefusal(['--auto-merge'])).toContain('never auto-merged');
    expect(prLandingRefusal(['--base=main'])).toContain('promotion-only');
    expect(prLandingRefusal(['--base=dev'])).toBeNull();
    expect(prLandingRefusal(['--squash'])).toContain('serial integrator direct-push');
    expect(prLandingRefusal(['--rebase'])).toContain('serial integrator direct-push');
    expect(prLandingRefusal(['--merge-method=squash'])).toContain('never auto-merged');
    expect(prLandingRefusal(['--head', 'agent/x'])).toContain('never auto-merged');
  });

  test('add/add requests log unions both entries; add/add code stays a conflict', () => {
    const log = resolveConflict(
      '.agents/notes/requests/2026-12-29.md',
      '',
      '# 2026-12-29\n\n> ours\n',
      '# 2026-12-29\n\n> theirs\n',
    );
    expect(log.kind).toBe('resolved');
    if (log.kind === 'resolved') {
      expect(log.text).toContain('> ours');
      expect(log.text).toContain('> theirs');
    }
    const code = resolveConflict(
      'packages/client/src/lib/help/whats-new/part-99.ts',
      '',
      "export const P = [{ title: 'ours' }];\n",
      "export const P = [{ title: 'theirs' }];\n",
    );
    expect(code.kind).toBe('conflict');
  });

  test('database checklist unions keyset clauses on the same box and recomputes counts', () => {
    const doc = (counts: string, keyset: string, other = '- [ ] Other box') =>
      [
        '# DB programme',
        '',
        `**Counts (measured 2026-12-30): ${counts}.**`,
        'Per section (checked/open): §1 0/1 · §2 0/1. Prose tail.',
        '',
        '## 1. First',
        '',
        '- [x] Done box — evidence',
        '',
        '## 2. Second',
        '',
        keyset,
        other,
        '',
      ].join('\n');
    const base = doc(
      '1 checked / 2 open / 3 total',
      '- [ ] Cursor (keyset) pagination — mechanism landed; remaining list APIs remain',
    );
    const ours = doc(
      '1 checked / 2 open / 3 total',
      '- [ ] Cursor (keyset) pagination — mechanism landed; `sheet.list` pages (`sheet-keyset.ts`; limit 100); remaining list APIs remain',
    );
    const theirs = doc(
      '2 checked / 1 open / 3 total',
      '- [ ] Cursor (keyset) pagination — mechanism landed; `music.list` pages; remaining list APIs remain',
      '- [x] Other box — verified',
    );
    const result = resolveConflict('.agents/notes/requirements/database.md', base, ours, theirs);
    expect(result.kind).toBe('resolved');
    if (result.kind !== 'resolved') return;
    expect(result.via).toBe('database checklist semantic merge');
    // Both clauses land once, before the remains clause; the
    // flipped box and the recomputed counts agree with the boxes.
    expect(result.text).toContain(
      '- [ ] Cursor (keyset) pagination — mechanism landed; ' +
        '`sheet.list` pages (`sheet-keyset.ts`; limit 100); `music.list` pages; ' +
        'remaining list APIs remain',
    );
    expect(result.text).toContain('- [x] Other box — verified');
    expect(result.text).toContain(
      '**Counts (measured 2026-12-30): 2 checked / 1 open / 3 total.**',
    );
    expect(result.text).toContain('Per section (checked/open): §1 1/0 · §2 1/1. Prose tail.');
    expect(isRuleResolvedConflictPath('.agents/notes/requirements/database.md')).toBe(true);
    expect(isRuleResolvedConflictPath('packages/server/src/sheet.ts')).toBe(false);
  });

  test('database checklist holds only true same-box disagreements', () => {
    const file = '.agents/notes/requirements/database.md';
    const base = '## 1. S\n\n- [ ] Box — base evidence; remains: alpha\n';
    // Opposite verdicts: one side checks it, the other keeps it
    // open with new evidence.
    const opposite = resolveConflict(
      file,
      base,
      '## 1. S\n\n- [x] Box — base evidence; verified live\n',
      '## 1. S\n\n- [ ] Box — base evidence; remains: alpha, beta\n',
    );
    expect(opposite.kind).toBe('conflict');
    // Rival remainders for the same remains clause.
    const rival = resolveConflict(
      file,
      base,
      '## 1. S\n\n- [ ] Box — base evidence; alpha landed; remains: beta\n',
      '## 1. S\n\n- [ ] Box — base evidence; alpha landed; remains: gamma\n',
    );
    expect(rival.kind).toBe('conflict');
    // Prose both sides rewrote still conflicts outside the boxes.
    const prose = resolveConflict(
      file,
      'Intro base.\n\n- [ ] Box — a\n',
      'Intro ours.\n\n- [ ] Box — a; ours clause\n',
      'Intro theirs.\n\n- [ ] Box — a; theirs clause\n',
    );
    expect(prose.kind).toBe('conflict');
    // One side replacing the remains clause while the other adds
    // evidence unions: evidence first, new remainder last.
    const union = resolveConflict(
      file,
      base,
      '## 1. S\n\n- [ ] Box — base evidence; alpha landed; remains: beta\n',
      '## 1. S\n\n- [ ] Box — base evidence; gate added; remains: alpha\n',
    );
    expect(union).toMatchObject({ kind: 'resolved' });
    if (union.kind === 'resolved') {
      expect(union.text).toContain(
        '- [ ] Box — base evidence; alpha landed; gate added; remains: beta',
      );
    }
  });

  test('clean 3-way merge keeps marker-looking content lines', () => {
    const base = '<<<<<<< HEAD\nquoted conflict\n=======\nend\n';
    const result = resolveConflict(
      'docs/conflicts.md',
      base,
      base.replace('quoted conflict', 'quoted conflict, ours'),
      base.replace('end', 'end, theirs'),
    );
    expect(result).toEqual({
      kind: 'resolved',
      via: '3-way merge',
      text: '<<<<<<< HEAD\nquoted conflict, ours\n=======\nend, theirs\n',
    });
  });
});

// ---------- real git temp repos: serial integrator direct-push ----------

interface Repo {
  dir: string;
  origin: string;
  lock: string;
  git: (...args: string[]) => string;
  write: (file: string, text: string) => void;
  commit: (message: string) => void;
  branchWith: (branch: string, file: string, text: string) => void;
  run: (script: string, ...args: string[]) => { code: number; out: string };
  originDev: () => string;
  cleanup: () => void;
}

function makeRepo(): Repo {
  const base = mkdtempSync(path.join(tmpdir(), 'dockflow-land-test-'));
  const dir = path.join(base, 'repo');
  const origin = path.join(base, 'origin.git');
  const lock = path.join(base, 'integration.lock');
  const env = {
    ...process.env,
    GIT_AUTHOR_NAME: 'Integrator',
    GIT_AUTHOR_EMAIL: 'integrator@example.com',
    GIT_COMMITTER_NAME: 'Integrator',
    GIT_COMMITTER_EMAIL: 'integrator@example.com',
  };
  const sh = (cmd: string[], cwd: string) => {
    const proc = Bun.spawnSync(cmd, { cwd, env, stdout: 'pipe', stderr: 'pipe' });
    const out = proc.stdout.toString() + proc.stderr.toString();
    if (proc.exitCode !== 0) throw new Error(`${cmd.join(' ')} failed: ${out}`);
    return out.trim();
  };
  mkdirSync(dir, { recursive: true });
  sh(['git', 'init', '--bare', origin], base);
  sh(['git', 'init', '-b', 'dev'], dir);
  const git = (...args: string[]) => sh(['git', ...args], dir);
  const write = (file: string, text: string) => {
    mkdirSync(path.dirname(path.join(dir, file)), { recursive: true });
    writeFileSync(path.join(dir, file), text);
  };
  const commit = (message: string) => {
    git('add', '-A');
    git('commit', '-m', message);
  };
  write('code.txt', 'line one\nline two\nline three\n');
  commit('base');
  git('remote', 'add', 'origin', origin);
  git('push', 'origin', 'dev');
  return {
    dir,
    origin,
    lock,
    git,
    write,
    commit,
    branchWith(branch, file, text) {
      git('checkout', '-b', branch, 'dev');
      write(file, text);
      commit(`work on ${branch}`);
      git('push', 'origin', branch);
      git('checkout', 'dev');
    },
    run(script, ...args) {
      const proc = Bun.spawnSync(['bun', path.join(scripts, script), ...args], {
        cwd: dir,
        env: { ...env, DOCKFLOW_LAND_ROOT: dir, DOCKFLOW_LAND_LOCK: lock },
        stdout: 'pipe',
        stderr: 'pipe',
      });
      return { code: proc.exitCode ?? -1, out: proc.stdout.toString() + proc.stderr.toString() };
    },
    originDev: () => sh(['git', '--git-dir', origin, 'rev-parse', 'dev'], base),
    cleanup: () => rmSync(base, { recursive: true, force: true }),
  };
}

describe('land-all / merge-queue in real git repos', () => {
  // Each case spawns real git + the CLI; generous timeout for loaded VMs.
  const repoTest = (name: string, fn: () => void) => test(name, fn, 180_000);
  repoTest('land-all merges tips serially into dev and pushes dev directly', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/alpha', 'alpha.txt', 'alpha\n');
      repo.branchWith('agent/beta', 'beta.txt', 'beta\n');
      const run = repo.run('land-all.ts');
      expect(run.code).toBe(0);
      expect(run.out).toContain('landed 2/2 stack(s) into dev, pushed to origin, held 0');
      expect(repo.git('rev-parse', 'dev')).toBe(repo.originDev());
      expect(readFileSync(path.join(repo.dir, 'alpha.txt'), 'utf8')).toBe('alpha\n');
      expect(readFileSync(path.join(repo.dir, 'beta.txt'), 'utf8')).toBe('beta\n');
      // Landed-this-run branches survive for their agents; the next
      // run cleans merged branches locally and on the remote.
      expect(repo.git('branch', '--list', 'agent/alpha')).toContain('agent/alpha');
      const second = repo.run('land-all.ts');
      expect(second.code).toBe(0);
      expect(repo.git('branch', '--list', 'agent/alpha')).toBe('');
      expect(repo.git('ls-remote', 'origin', 'agent/alpha')).toBe('');
      expect(repo.git('ls-remote', 'origin', 'agent/beta')).toBe('');
    } finally {
      repo.cleanup();
    }
  });

  repoTest('a conflicting tip is held with dev untouched while the batch lands', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/clean', 'clean.txt', 'clean\n');
      repo.branchWith('agent/clash', 'code.txt', 'line one\nbranch version\nline three\n');
      repo.write('code.txt', 'line one\ndev version\nline three\n');
      repo.commit('dev moves code.txt');
      repo.git('push', 'origin', 'dev');
      const run = repo.run('land-all.ts');
      expect(run.code).toBe(1);
      expect(run.out).toContain('held agent/clash: code.txt');
      expect(run.out).toContain('landed 1/2 stack(s) into dev, pushed to origin, held 1');
      // The clean tip reached origin/dev; code.txt is dev's exact
      // version, never a fused union of both sides.
      expect(repo.git('rev-parse', 'dev')).toBe(repo.originDev());
      expect(readFileSync(path.join(repo.dir, 'clean.txt'), 'utf8')).toBe('clean\n');
      expect(readFileSync(path.join(repo.dir, 'code.txt'), 'utf8')).toBe(
        'line one\ndev version\nline three\n',
      );
      expect(repo.git('status', '--porcelain')).toBe('');
    } finally {
      repo.cleanup();
    }
  });

  repoTest('append-only requests entries from both sides land together', () => {
    const repo = makeRepo();
    try {
      const file = '.agents/notes/requests/2026-12-29.md';
      repo.write(file, '# 2026-12-29\n\n## 00:00 CET\n\n> first\n');
      repo.commit('requests log');
      repo.git('push', 'origin', 'dev');
      repo.branchWith(
        'agent/request',
        file,
        '# 2026-12-29\n\n## 00:00 CET\n\n> first\n\n## 01:00 CET\n\n> from branch\n',
      );
      repo.write(file, '# 2026-12-29\n\n## 00:00 CET\n\n> first\n\n## 02:00 CET\n\n> from dev\n');
      repo.commit('dev appends request');
      repo.git('push', 'origin', 'dev');
      const run = repo.run('land-all.ts', '--only', 'agent/request');
      expect(run.code).toBe(0);
      const mergedLines = readFileSync(path.join(repo.dir, file), 'utf8').split('\n');
      expect(mergedLines).toContain('> from branch');
      expect(mergedLines).toContain('> from dev');
      expect(mergedLines.filter((line) => line === '> first')).toHaveLength(1);
      expect(repo.git('rev-parse', 'dev')).toBe(repo.originDev());
    } finally {
      repo.cleanup();
    }
  });

  repoTest('dry-run, PR-landing flags, dirty dev and a held lock change nothing', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/alpha', 'alpha.txt', 'alpha\n');
      const before = repo.originDev();
      const dry = repo.run('land-all.ts', '--dry-run');
      expect(dry.code).toBe(0);
      expect(dry.out).toContain('agent/alpha (+1 commits)');
      expect(repo.originDev()).toBe(before);
      expect(repo.git('rev-parse', 'dev')).toBe(before);

      for (const args of [
        ['--base', 'main'],
        ['--pr', '7'],
        ['--batches', '2'],
        ['--speculative'],
      ]) {
        const refused = repo.run('land-all.ts', ...args);
        expect(refused.code).toBe(2);
        expect(refused.out).toContain('refused');
      }
      expect(repo.originDev()).toBe(before);

      repo.write('dirty.txt', 'uncommitted\n');
      const dirty = repo.run('land-all.ts');
      expect(dirty.code).toBe(1);
      expect(dirty.out).toContain('dev checkout is dirty');
      rmSync(path.join(repo.dir, 'dirty.txt'));

      mkdirSync(repo.lock);
      writeFileSync(path.join(repo.lock, 'pid'), String(process.pid));
      const locked = repo.run('land-all.ts');
      expect(locked.code).toBe(1);
      expect(locked.out).toContain('another integration is running');
      rmSync(repo.lock, { recursive: true, force: true });
      expect(repo.originDev()).toBe(before);
    } finally {
      repo.cleanup();
    }
  });

  repoTest('merge-queue lands one branch by direct push and cleans it up', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/solo', 'solo.txt', 'solo\n');
      const run = repo.run('merge-queue.ts', 'agent/solo', '--skip-gates');
      expect(run.code).toBe(0);
      expect(run.out).toContain('agent/solo landed into dev and pushed to origin');
      expect(repo.git('rev-parse', 'dev')).toBe(repo.originDev());
      expect(readFileSync(path.join(repo.dir, 'solo.txt'), 'utf8')).toBe('solo\n');
      expect(repo.git('branch', '--list', 'agent/solo')).toBe('');
      expect(repo.git('ls-remote', 'origin', 'agent/solo')).toBe('');
    } finally {
      repo.cleanup();
    }
  });

  repoTest('merge-queue holds a conflicting branch and refuses PR landing', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/clash', 'code.txt', 'line one\nbranch version\nline three\n');
      repo.write('code.txt', 'line one\ndev version\nline three\n');
      repo.commit('dev moves code.txt');
      repo.git('push', 'origin', 'dev');
      const before = repo.originDev();
      const run = repo.run('merge-queue.ts', 'agent/clash', '--skip-gates');
      expect(run.code).toBe(1);
      expect(run.out).toContain('held on conflicts in code.txt');
      expect(repo.originDev()).toBe(before);
      expect(repo.git('status', '--porcelain')).toBe('');
      const refused = repo.run('merge-queue.ts', 'agent/clash', '--auto-merge');
      expect(refused.code).toBe(2);
      expect(refused.out).toContain('never auto-merged');
    } finally {
      repo.cleanup();
    }
  });
  repoTest('land-all batch-lands only agent/* slices and validates --limit/--only', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('screenshots', 'shots.txt', 'shots\n');
      repo.branchWith('agent/ok', 'ok.txt', 'ok\n');
      for (const args of [
        ['--limit', '-1'],
        ['--limit', '0'],
        ['--limit', 'many'],
      ]) {
        const refused = repo.run('land-all.ts', ...args);
        expect(refused.code).toBe(2);
        expect(refused.out).toContain('--limit');
      }
      const unknown = repo.run('land-all.ts', '--only', 'agent/nope');
      expect(unknown.code).toBe(2);
      expect(unknown.out).toContain('agent/nope');
      const run = repo.run('land-all.ts');
      expect(run.code).toBe(0);
      expect(run.out).toContain('skipping non-slice branch(es) screenshots');
      expect(readFileSync(path.join(repo.dir, 'ok.txt'), 'utf8')).toBe('ok\n');
      expect(repo.git('branch', '--list', 'screenshots')).toContain('screenshots');
      expect(repo.git('ls-remote', 'origin', 'screenshots')).toContain('screenshots');
      expect(repo.git('ls-tree', '--name-only', 'dev')).toBe('code.txt\nok.txt');
    } finally {
      repo.cleanup();
    }
  });

  repoTest('batch preflight gates the push and the recovery re-run', () => {
    const repo = makeRepo();
    try {
      const pkg = (exit: number) =>
        JSON.stringify({ scripts: { preflight: `bun -e "process.exit(${exit})"` } });
      repo.write('package.json', pkg(1));
      repo.commit('failing preflight');
      repo.git('push', 'origin', 'dev');
      repo.branchWith('agent/gated', 'gated.txt', 'gated\n');
      const before = repo.originDev();
      const held = repo.run('land-all.ts');
      expect(held.code).toBe(1);
      expect(held.out).toContain('batch preflight failed');
      expect(repo.originDev()).toBe(before);
      // Fix the gate on dev; the re-run verifies the ahead batch
      // (recovery path) and pushes it.
      repo.write('package.json', pkg(0));
      repo.commit('passing preflight');
      const landed = repo.run('land-all.ts');
      expect(landed.code).toBe(0);
      expect(repo.git('rev-parse', 'dev')).toBe(repo.originDev());
      expect(readFileSync(path.join(repo.dir, 'gated.txt'), 'utf8')).toBe('gated\n');
      // merge-queue runs the same gate for a single branch.
      repo.write('package.json', pkg(1));
      repo.commit('failing preflight again');
      repo.git('push', 'origin', 'dev');
      repo.branchWith('agent/gated-two', 'gated-two.txt', 'two\n');
      const beforeTwo = repo.originDev();
      const heldTwo = repo.run('merge-queue.ts', 'agent/gated-two');
      expect(heldTwo.code).toBe(1);
      expect(heldTwo.out).toContain('batch preflight failed');
      expect(repo.originDev()).toBe(beforeTwo);
    } finally {
      repo.cleanup();
    }
  });

  repoTest('merge-queue refuses dev/main, unknown flags and missing branches', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/solo', 'solo.txt', 'solo\n');
      const before = repo.originDev();
      for (const args of [['dev'], ['main'], ['agent/solo', '--frobnicate'], []]) {
        const run = repo.run('merge-queue.ts', ...args);
        expect(run.code).toBe(2);
      }
      const missing = repo.run('merge-queue.ts', 'agent/nope', '--skip-gates');
      expect(missing.code).toBe(1);
      expect(missing.out).toContain('agent/nope not found');
      // Nothing landed, branch intact for the integrator.
      expect(repo.originDev()).toBe(before);
      expect(repo.git('branch', '--list', 'agent/solo')).toContain('agent/solo');
    } finally {
      repo.cleanup();
    }
  });

  repoTest('merge-queue dry-run and already-integrated change nothing', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/solo', 'solo.txt', 'solo\n');
      const before = repo.originDev();
      const dry = repo.run('merge-queue.ts', 'agent/solo', '--dry-run');
      expect(dry.code).toBe(0);
      expect(dry.out).toContain('dry run — no merge performed');
      expect(repo.originDev()).toBe(before);
      expect(repo.git('branch', '--list', 'agent/solo')).toContain('agent/solo');
      // A branch with no commits ahead of dev is already integrated.
      repo.git('branch', 'agent/at-dev', 'dev');
      const done = repo.run('merge-queue.ts', 'agent/at-dev', '--skip-gates');
      expect(done.code).toBe(0);
      expect(done.out).toContain('already integrated into dev');
      expect(repo.originDev()).toBe(before);
    } finally {
      repo.cleanup();
    }
  });

  repoTest('merge-queue --no-cleanup keeps branch; dirty worktree is kept', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/kept', 'kept.txt', 'kept\n');
      const kept = repo.run('merge-queue.ts', 'agent/kept', '--skip-gates', '--no-cleanup');
      expect(kept.code).toBe(0);
      expect(readFileSync(path.join(repo.dir, 'kept.txt'), 'utf8')).toBe('kept\n');
      expect(repo.git('branch', '--list', 'agent/kept')).toContain('agent/kept');
      expect(repo.git('ls-remote', 'origin', 'agent/kept')).toContain('agent/kept');

      // Dirty slice worktree: landing still happens, cleanup keeps
      // the worktree and branch so uncommitted work is never lost.
      repo.branchWith('agent/dirty', 'dirty.txt', 'dirty\n');
      const wt = path.join(repo.dir, '..', 'dirty-wt');
      repo.git('worktree', 'add', wt, 'agent/dirty');
      writeFileSync(path.join(wt, 'wip.txt'), 'uncommitted\n');
      const run = repo.run('merge-queue.ts', 'agent/dirty', '--skip-gates');
      expect(run.code).toBe(0);
      expect(run.out).toContain('keeping dirty worktree');
      expect(readFileSync(path.join(repo.dir, 'dirty.txt'), 'utf8')).toBe('dirty\n');
      expect(readFileSync(path.join(wt, 'wip.txt'), 'utf8')).toBe('uncommitted\n');
      expect(repo.git('branch', '--list', 'agent/dirty')).toContain('agent/dirty');
    } finally {
      repo.cleanup();
    }
  });

  repoTest('cleanup keeps a remote branch that moved after landing', () => {
    const repo = makeRepo();
    try {
      repo.branchWith('agent/done', 'done.txt', 'done\n');
      const landedSha = repo.git('rev-parse', 'agent/done');
      const run = repo.run('land-all.ts');
      expect(run.code).toBe(0);
      // Remote gains a commit after landing; local ref stays at the
      // landed commit, so cleanup must not delete the remote branch.
      repo.git('checkout', 'agent/done');
      repo.write('extra.txt', 'extra\n');
      repo.commit('work after landing');
      repo.git('push', 'origin', 'agent/done');
      repo.git('checkout', 'dev');
      repo.git('branch', '-f', 'agent/done', landedSha);
      const second = repo.run('land-all.ts');
      expect(second.code).toBe(0);
      expect(second.out).toContain('kept remote agent/done');
      expect(repo.git('branch', '--list', 'agent/done')).toBe('');
      expect(repo.git('ls-remote', 'origin', 'agent/done')).toContain('agent/done');
    } finally {
      repo.cleanup();
    }
  });
});
