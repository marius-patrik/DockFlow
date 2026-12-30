import { describe, expect, test } from 'bun:test';
import { spawnSync } from 'node:child_process';
import {
  chmodSync,
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  readFileSync,
  rmSync,
  symlinkSync,
  writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { aria2Path } from '../../../packages/server/src/music/aria2-path';

const root = path.join(import.meta.dir, '../../..');
const ensureStack = path.join(root, '.dev/ops/ensure-stack.sh');

/**
 * Behavioural sandbox for ensure-stack.sh (PLAN 34): the real script
 * runs against a temp home/project/tools tree with stubbed systemctl,
 * curl, apt-get, dpkg-deb and python on PATH, so install blocks are
 * proven by their effects (files created, wrappers that run, timers
 * enabled) instead of source-text pins.
 */
interface Sandbox {
  dir: string;
  env: Record<string, string>;
  log: string;
  run: (extraEnv?: Record<string, string>, args?: string[]) => { status: number; stdout: string };
  logLines: () => string[];
  clearLog: () => void;
  cleanup: () => void;
}

function stub(dir: string, name: string, body: string): void {
  const file = path.join(dir, name);
  writeFileSync(file, `#!/bin/sh\n${body}\n`);
  chmodSync(file, 0o755);
}

function makeSandbox(): Sandbox {
  const dir = mkdtempSync(path.join(tmpdir(), 'dockflow-ensure-stack-'));
  const bin = path.join(dir, 'bin');
  const log = path.join(dir, 'stub.log');
  for (const sub of ['bin', 'home', 'project', 'systemd', 'runner/.git']) {
    mkdirSync(path.join(dir, sub), { recursive: true });
  }
  writeFileSync(log, '');
  // PATH is the stub bin only: a host aria2c/yt-dlp must not leak in
  // and skip the install blocks under test. Coreutils the script
  // needs are symlinked in by name.
  for (const tool of [
    'sh',
    'sed',
    'grep',
    'head',
    'cmp',
    'cp',
    'rm',
    'mkdir',
    'chmod',
    'dirname',
    'mktemp',
    'tar',
    'cat',
    'id',
    'touch',
    'xz',
    'gzip',
    'ls',
    'sort',
    'tr',
    'mv',
    'basename',
  ]) {
    for (const dir of ['/usr/bin', '/bin']) {
      const target = path.join(dir, tool);
      if (existsSync(target)) {
        symlinkSync(target, path.join(bin, tool));
        break;
      }
    }
  }
  stub(bin, 'systemctl', 'echo "systemctl $*" >> "$STUB_LOG"\nexit 0');
  stub(
    bin,
    'curl',
    [
      'echo "curl $*" >> "$STUB_LOG"',
      'if [ "${STUB_CURL_FAIL:-}" = 1 ]; then exit 22; fi',
      'out=',
      'prev=',
      'for arg in "$@"; do if [ "$prev" = -o ]; then out=$arg; fi; prev=$arg; done',
      'if [ -n "$out" ]; then printf "#!/bin/sh\\necho fake-tool\\n" > "$out"; fi',
      'exit 0',
    ].join('\n'),
  );
  stub(
    bin,
    'apt-get',
    [
      'echo "apt-get $*" >> "$STUB_LOG"',
      'if [ "${STUB_APT_FAIL:-}" = 1 ]; then exit 1; fi',
      'touch aria2_1.deb libaria2-0_1.deb ngspice_1.deb',
      'exit 0',
    ].join('\n'),
  );
  stub(
    bin,
    'dpkg-deb',
    [
      'echo "dpkg-deb $*" >> "$STUB_LOG"',
      'dest=$3',
      'mkdir -p "$dest/usr/bin"',
      'for tool in aria2c ngspice; do',
      '  printf "#!/bin/sh\\necho %s LD_LIBRARY_PATH=\\$LD_LIBRARY_PATH args=\\$*\\n" "$tool" > "$dest/usr/bin/$tool"',
      '  chmod +x "$dest/usr/bin/$tool"',
      'done',
      'exit 0',
    ].join('\n'),
  );
  stub(bin, 'gh', 'exit 0');
  stub(bin, 'git', 'echo "git $*" >> "$STUB_LOG"\nexit 0');
  stub(bin, 'useradd', 'exit 0');
  stub(
    bin,
    'python3-stub',
    [
      'echo "python $*" >> "$STUB_LOG"',
      'if [ "$1" = -m ] && [ "$2" = venv ]; then',
      '  mkdir -p "$3/bin"',
      '  printf "#!/bin/sh\\nexit 0\\n" > "$3/bin/python"',
      '  printf "#!/bin/sh\\necho pip \\$* >> \\$STUB_LOG\\n" > "$3/bin/pip"',
      '  chmod +x "$3/bin/python" "$3/bin/pip"',
      'fi',
      'exit 0',
    ].join('\n'),
  );
  const env: Record<string, string> = {
    PATH: bin,
    HOME: path.join(dir, 'home'),
    STUB_LOG: log,
    DOCKFLOW_HOME: path.join(dir, 'home'),
    DOCKFLOW_PROJECT_DIR: path.join(dir, 'project'),
    DOCKFLOW_TOOLS_DIR: path.join(dir, 'tools'),
    DOCKFLOW_SYSTEMD_DIR: path.join(dir, 'systemd'),
    DOCKFLOW_SYSTEMCTL_BIN: path.join(bin, 'systemctl'),
    DOCKFLOW_BRANCH_HYGIENE_RUNNER: path.join(dir, 'runner'),
    DOCKFLOW_BACKUP_DIR: path.join(dir, 'backups'),
    DOCKFLOW_PITR_DIR: path.join(dir, 'pitr'),
    DOCKFLOW_BUN_BIN: path.join(bin, 'gh'),
    DOCKFLOW_PYTHON_BIN: path.join(bin, 'python3-stub'),
    GH_BIN: path.join(bin, 'gh'),
  };
  return {
    dir,
    env,
    log,
    run: (extraEnv = {}, args = []) => {
      const result = spawnSync('sh', [ensureStack, ...args], {
        env: { ...env, ...extraEnv },
        encoding: 'utf8',
        timeout: 60_000,
      });
      return { status: result.status ?? 1, stdout: `${result.stdout}${result.stderr}` };
    },
    logLines: () => readFileSync(log, 'utf8').split('\n').filter(Boolean),
    clearLog: () => writeFileSync(log, ''),
    cleanup: () => rmSync(dir, { recursive: true, force: true }),
  };
}

// TODO row 64: ensure-stack reinstalls CAD kernel venv, aria2 and
// yt-dlp after a VM replacement (ngspice already did).
describe('ensure-stack tool reinstall (row 64)', () => {
  test('defaults derive yt-dlp, aria2, CAD venv and backup locations from home', () => {
    const sandbox = makeSandbox();
    try {
      const result = spawnSync(
        'sh',
        [
          '-c',
          '. "$1"; printf "%s\\n" "$YT_DLP_BIN" "$ARIA2_BIN" "$DOCKFLOW_CAD_VENV_DIR" "$DOCKFLOW_CAD_OCP_PACKAGE" "$DOCKFLOW_BACKUP_DIR"',
          'sh',
          path.join(root, '.dev/ops/defaults.sh'),
        ],
        {
          env: { PATH: sandbox.env.PATH, HOME: sandbox.env.HOME, DOCKFLOW_HOME: sandbox.env.HOME },
          encoding: 'utf8',
        },
      );
      expect(result.status).toBe(0);
      expect(result.stdout.trim().split('\n')).toEqual([
        path.join(sandbox.dir, 'home/workspace/tools/music/yt-dlp'),
        path.join(sandbox.dir, 'home/workspace/tools/aria2/aria2c'),
        path.join(sandbox.dir, 'home/workspace/tools/cad-venv'),
        'cadquery-ocp==8.0.1.2.0',
        path.join(sandbox.dir, 'home/workspace/backups/dockflow'),
      ]);
    } finally {
      sandbox.cleanup();
    }
  });

  test('fresh host installs yt-dlp, aria2 wrapper and CAD venv; rerun downloads nothing', () => {
    const sandbox = makeSandbox();
    try {
      const first = sandbox.run();
      expect(first.status).toBe(0);
      const tools = path.join(sandbox.dir, 'tools');
      // yt-dlp downloaded from the release asset and made executable.
      expect(existsSync(path.join(tools, 'music/yt-dlp'))).toBe(true);
      expect(
        sandbox.logLines().filter((line) => line.includes('yt-dlp/releases/latest/download/')),
      ).toEqual([
        `curl -fsSL https://github.com/yt-dlp/yt-dlp/releases/latest/download/yt-dlp_linux -o ${tools}/music/yt-dlp.tmp`,
      ]);
      // aria2 .debs extracted; the wrapper runs the extracted binary
      // with its library path pointed at the same tree.
      expect(sandbox.logLines()).toContain('apt-get download aria2 libaria2-0');
      const wrapper = spawnSync(path.join(tools, 'aria2/aria2c'), ['--version'], {
        encoding: 'utf8',
      });
      expect(wrapper.status).toBe(0);
      expect(wrapper.stdout).toBe(
        `aria2c LD_LIBRARY_PATH=${tools}/aria2/usr/lib/x86_64-linux-gnu:${tools}/aria2/usr/lib/aarch64-linux-gnu args=--version\n`,
      );
      // CAD venv rebuilt because OCP cannot import, pinned package.
      expect(existsSync(path.join(tools, 'cad-venv/bin/python'))).toBe(true);
      expect(sandbox.logLines()).toContain('pip install --quiet cadquery-ocp==8.0.1.2.0');

      // Second run on the same host: every tool present, so no
      // download, apt or venv work happens again.
      sandbox.clearLog();
      const second = sandbox.run();
      expect(second.status).toBe(0);
      expect(
        sandbox.logLines().filter((line) => /yt-dlp|^(apt-get|python|pip) /.test(line)),
      ).toEqual([]);
    } finally {
      sandbox.cleanup();
    }
  }, 120_000);

  test('download failures are fail-soft and the CAD venv opt-out is honoured', () => {
    const sandbox = makeSandbox();
    try {
      const result = sandbox.run({
        STUB_CURL_FAIL: '1',
        STUB_APT_FAIL: '1',
        DOCKFLOW_SKIP_CAD_VENV: '1',
      });
      expect(result.status).toBe(0);
      expect(result.stdout).toContain('yt-dlp download failed');
      expect(result.stdout).toContain('aria2 download failed');
      expect(existsSync(path.join(sandbox.dir, 'tools/music/yt-dlp'))).toBe(false);
      expect(existsSync(path.join(sandbox.dir, 'tools/cad-venv'))).toBe(false);
      expect(sandbox.logLines().filter((line) => line.startsWith('python '))).toEqual([]);
    } finally {
      sandbox.cleanup();
    }
  }, 120_000);
});

// TODO row 65 (#341): ensure-stack renders/installs/enables the daily
// backup timer and creates its destination; the service pins the dir.
describe('ensure-stack backup timer wiring (row 65)', () => {
  test('render-only emits both backup units with the destination substituted', () => {
    const sandbox = makeSandbox();
    try {
      const out = path.join(sandbox.dir, 'rendered');
      const result = sandbox.run({}, ['--render-only', out]);
      expect(result.status).toBe(0);
      expect(readdirSync(out).sort()).toEqual([
        'dockflow-api.service',
        'dockflow-backup.service',
        'dockflow-backup.timer',
        'dockflow-branch-hygiene.service',
        'dockflow-branch-hygiene.timer',
        'dockflow-branch-sync.service',
        'dockflow-branch-sync.timer',
        'dockflow-capacity.service',
        'dockflow-capacity.timer',
        'dockflow-db.service',
        'dockflow-dev.service',
        'dockflow-litellm.service',
        'dockflow-pitr.service',
        'dockflow-pitr.timer',
        'dockflow-restore-drill.service',
        'dockflow-restore-drill.timer',
        'dockflow-tunnel.service',
      ]);
      const service = readFileSync(path.join(out, 'dockflow-backup.service'), 'utf8');
      expect(
        service.split('\n').filter((line) => line.startsWith('Environment=DOCKFLOW_BACKUP_DIR=')),
      ).toEqual([`Environment=DOCKFLOW_BACKUP_DIR=${path.join(sandbox.dir, 'backups')}`]);
      for (const file of readdirSync(out)) {
        const placeholders = readFileSync(path.join(out, file), 'utf8').match(/@[A-Z][A-Z0-9_]*@/g);
        expect(placeholders ?? []).toEqual([]);
      }
    } finally {
      sandbox.cleanup();
    }
  }, 120_000);

  test('install creates the destination and enables the backup timer', () => {
    const sandbox = makeSandbox();
    try {
      const result = sandbox.run({ DOCKFLOW_SKIP_CAD_VENV: '1' });
      expect(result.status).toBe(0);
      expect(existsSync(path.join(sandbox.dir, 'backups'))).toBe(true);
      expect(existsSync(path.join(sandbox.dir, 'pitr/wal'))).toBe(true);
      expect(existsSync(path.join(sandbox.dir, 'systemd/dockflow-backup.service'))).toBe(true);
      expect(existsSync(path.join(sandbox.dir, 'systemd/dockflow-backup.timer'))).toBe(true);
      expect(sandbox.logLines()).toContain(
        'systemctl enable --now dockflow-backup.timer dockflow-pitr.timer dockflow-restore-drill.timer',
      );
      expect(sandbox.logLines()).toContain('systemctl is-enabled dockflow-backup.timer');
    } finally {
      sandbox.cleanup();
    }
  }, 120_000);
});

describe('aria2Path', () => {
  test('ARIA2_BIN env wins', () => {
    const previous = process.env.ARIA2_BIN;
    process.env.ARIA2_BIN = '/opt/custom/aria2c';
    try {
      expect(aria2Path()).toBe('/opt/custom/aria2c');
    } finally {
      if (previous === undefined) delete process.env.ARIA2_BIN;
      else process.env.ARIA2_BIN = previous;
    }
  });

  test('falls back to managed install or bare aria2c', () => {
    const previous = process.env.ARIA2_BIN;
    delete process.env.ARIA2_BIN;
    try {
      const resolved = aria2Path();
      expect(resolved === 'aria2c' || resolved.endsWith('workspace/tools/aria2/aria2c')).toBe(true);
    } finally {
      if (previous !== undefined) process.env.ARIA2_BIN = previous;
    }
  });
});
