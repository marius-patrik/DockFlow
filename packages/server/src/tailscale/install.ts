import { createHash } from 'node:crypto';
import { chmod, mkdir, rename, rm, writeFile } from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { readBodyWithCap } from '../read-body-with-cap';
import { tailscaleBinDir } from './tailscale-bin-dir';
import { fetchUpstream } from '../fetch-upstream';

const ARCH: Record<string, string> = { x64: 'amd64', arm64: 'arm64', ia32: '386', arm: 'arm' };

/**
 * Managed install: official static binaries from pkgs.tailscale.com,
 * version resolved from the `latest` redirect, SHA-256 verified
 * against the published checksum, extracted into data/tailscale/bin.
 * Linux only (static tarballs); other OSes use the system install.
 */
export async function installManagedTailscale(): Promise<{ version: string }> {
  if (os.platform() !== 'linux') {
    throw new Error(
      'Managed install is Linux-only; install Tailscale for your OS and Dockflow will use the system client.',
    );
  }
  const arch = ARCH[os.arch()];
  if (!arch) throw new Error(`No Tailscale static binary for architecture ${os.arch()}`);
  const latest = await fetchUpstream(
    `https://pkgs.tailscale.com/stable/tailscale_latest_${arch}.tgz`,
    { followRedirects: false, maxBytes: 64 * 1024, timeoutMs: 60_000 },
  );
  const location = latest.headers.find(([name]) => name === 'location')?.[1] ?? '';
  const match = location.match(/tailscale_([\d.]+)_/);
  if (!match) throw new Error('Could not resolve the latest Tailscale version');
  const version = match[1] ?? '';
  const base = `https://pkgs.tailscale.com/stable/tailscale_${version}_${arch}.tgz`;
  const [archiveRes, checksumRes] = await Promise.all([
    fetchUpstream(base, { maxBytes: 128 * 1024 * 1024, timeoutMs: 10 * 60_000 }),
    fetchUpstream(`${base}.sha256`, { maxBytes: 64 * 1024, timeoutMs: 60_000 }),
  ]);
  const ok = (status: number) => status >= 200 && status < 300;
  if (!ok(archiveRes.status) || !ok(checksumRes.status)) {
    throw new Error('Tailscale download failed');
  }
  const archive = archiveRes.body;
  const expected = new TextDecoder().decode(checksumRes.body).trim().split(/\s/)[0];
  const actual = createHash('sha256').update(archive).digest('hex');
  if (expected && actual !== expected) throw new Error('Tailscale download checksum mismatch');
  const binDir = tailscaleBinDir();
  await mkdir(binDir, { recursive: true, mode: 0o700 });
  const staging = path.join(binDir, '.staging');
  await rm(staging, { recursive: true, force: true });
  await mkdir(staging, { recursive: true });
  const tarball = path.join(staging, 'tailscale.tgz');
  await writeFile(tarball, archive);
  const extract = Bun.spawn(['tar', '-xzf', tarball, '-C', staging], {
    stdout: 'ignore',
    stderr: 'pipe',
  });
  if ((await extract.exited) !== 0) throw new Error('Could not extract Tailscale archive');
  const inner = path.join(staging, `tailscale_${version}_${arch}`);
  for (const name of ['tailscale', 'tailscaled']) {
    await rename(path.join(inner, name), path.join(binDir, name));
    await chmod(path.join(binDir, name), 0o755);
  }
  await rm(staging, { recursive: true, force: true });
  return { version };
}
