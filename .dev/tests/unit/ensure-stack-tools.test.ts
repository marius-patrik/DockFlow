import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { aria2Path } from '../../../packages/server/src/music/aria2-path';

const root = path.join(import.meta.dir, '../../..');
const ensureStack = readFileSync(path.join(root, '.dev/ops/ensure-stack.sh'), 'utf8');
const defaults = readFileSync(path.join(root, '.dev/ops/defaults.sh'), 'utf8');

// TODO row 64: ensure-stack reinstalls CAD kernel venv, aria2 and
// yt-dlp after a VM replacement (ngspice already did). These guards
// keep the three install blocks + their defaults from being dropped.
describe('ensure-stack tool reinstall (row 64)', () => {
  test('defaults define yt-dlp, aria2 and CAD venv locations', () => {
    expect(defaults).toContain('YT_DLP_BIN=${YT_DLP_BIN:-$DOCKFLOW_TOOLS_DIR/music/yt-dlp}');
    expect(defaults).toContain('ARIA2_BIN=${ARIA2_BIN:-$DOCKFLOW_TOOLS_DIR/aria2/aria2c}');
    expect(defaults).toContain(
      'DOCKFLOW_CAD_VENV_DIR=${DOCKFLOW_CAD_VENV_DIR:-$DOCKFLOW_TOOLS_DIR/cad-venv}',
    );
    expect(defaults).toContain('cadquery-ocp==');
  });

  test('yt-dlp downloads only when missing, fail-soft', () => {
    expect(ensureStack).toContain('if [ ! -x "$YT_DLP_BIN" ]');
    expect(ensureStack).toContain('yt-dlp/releases/latest/download/$DOCKFLOW_YT_DLP_ASSET');
    expect(ensureStack).toContain('yt-dlp download failed');
  });

  test('aria2 extracts .debs with LD_LIBRARY_PATH wrapper, fail-soft', () => {
    expect(ensureStack).toContain('apt-get download aria2 libaria2-0');
    expect(ensureStack).toContain('LD_LIBRARY_PATH=');
    expect(ensureStack).toContain('aria2 download failed');
  });

  test('CAD venv rebuilds only when OCP import is broken, opt-out exists', () => {
    expect(ensureStack).toContain('DOCKFLOW_SKIP_CAD_VENV');
    expect(ensureStack).toContain("-c 'import OCP'");
    expect(ensureStack).toContain('"$DOCKFLOW_PYTHON_BIN" -m venv "$DOCKFLOW_CAD_VENV_DIR"');
    expect(ensureStack).toContain('CAD venv rebuild failed');
  });
});

// TODO row 65 (#341): ensure-stack renders/installs/enables the daily
// backup timer and creates its destination; the service pins the dir.
describe('ensure-stack backup timer wiring (row 65)', () => {
  const backupService = readFileSync(
    path.join(root, '.dev/ops/backup/dockflow-backup.service'),
    'utf8',
  );

  test('defaults define the backup destination', () => {
    expect(defaults).toContain(
      'DOCKFLOW_BACKUP_DIR=${DOCKFLOW_BACKUP_DIR:-$DOCKFLOW_HOME/workspace/backups/dockflow}',
    );
  });

  test('render-only includes both backup units with the dir substituted', () => {
    expect(ensureStack).toContain('render_unit "$OPS_DIR/backup/$unit"');
    expect(ensureStack).toContain('@DOCKFLOW_BACKUP_DIR@');
    expect(backupService).toContain('Environment=DOCKFLOW_BACKUP_DIR=@DOCKFLOW_BACKUP_DIR@');
  });

  test('install creates the destination and enables the timer', () => {
    expect(ensureStack).toContain('mkdir -p "$DOCKFLOW_BACKUP_DIR"');
    expect(ensureStack).toContain('enable --now dockflow-backup.timer');
  });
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
