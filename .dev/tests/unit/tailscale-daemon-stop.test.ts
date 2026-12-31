import { describe, expect, test } from 'bun:test';
import { chmodSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { daemonInfo } from '../../../packages/server/src/tailscale/daemon-info';
import { ensureTailscaleDaemon } from '../../../packages/server/src/tailscale/ensure-tailscale-daemon';
import { stopManagedTailscaleDaemons } from '../../../packages/server/src/tailscale/stop-managed-tailscale-daemons';

/**
 * Managed update apply replaces the binaries on disk; a running
 * per-account tailscaled would keep executing the old binary, so the
 * update path stops managed daemons and the next CLI call respawns
 * from the new binary. A fake daemon proves stop + respawn.
 */
describe('managed tailscale daemon stop (update apply)', () => {
  test('stops the running daemon; next ensure respawns it', async () => {
    const dir = mkdtempSync(path.join(tmpdir(), 'df-ts-daemon-'));
    const cli = path.join(dir, 'tailscale');
    const daemon = path.join(dir, 'tailscaled');
    writeFileSync(cli, '#!/bin/sh\nexit 0\n');
    writeFileSync(
      daemon,
      '#!/bin/sh\nfor a in "$@"; do case "$a" in --socket=*) touch "${a#--socket=}";; esac; done\nexec sleep 60\n',
    );
    chmodSync(cli, 0o755);
    chmodSync(daemon, 0o755);
    const prevBin = process.env.DOCKFLOW_TAILSCALE_BIN;
    const prevDir = process.env.DOCKFLOW_TAILSCALE_DIR;
    process.env.DOCKFLOW_TAILSCALE_BIN = cli;
    process.env.DOCKFLOW_TAILSCALE_DIR = path.join(dir, 'data');
    try {
      const socket = await ensureTailscaleDaemon('stop-test-user');
      expect(socket).not.toBeNull();
      expect(daemonInfo('stop-test-user').running).toBe(true);
      expect(await stopManagedTailscaleDaemons()).toBe(1);
      expect(daemonInfo('stop-test-user').running).toBe(false);
      // Respawn from the (replaced) binary on next use, then clean up.
      expect(await ensureTailscaleDaemon('stop-test-user')).not.toBeNull();
      expect(daemonInfo('stop-test-user').running).toBe(true);
      expect(await stopManagedTailscaleDaemons()).toBe(1);
    } finally {
      await stopManagedTailscaleDaemons();
      if (prevBin === undefined) delete process.env.DOCKFLOW_TAILSCALE_BIN;
      else process.env.DOCKFLOW_TAILSCALE_BIN = prevBin;
      if (prevDir === undefined) delete process.env.DOCKFLOW_TAILSCALE_DIR;
      else process.env.DOCKFLOW_TAILSCALE_DIR = prevDir;
    }
  });
});
