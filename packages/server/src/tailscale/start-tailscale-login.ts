import { ensureTailscaleDaemon } from './ensure-tailscale-daemon';
import { findTailscaleBinary } from './find-tailscale-binary';

/** Interactive login runs in the background; status carries the auth URL. */
export async function startTailscaleLogin(userId: string, args: string[]): Promise<void> {
  const binary = findTailscaleBinary();
  if (!binary) throw new Error('tailscale binary not found');
  const socket = binary.mode === 'managed' ? await ensureTailscaleDaemon(userId) : null;
  Bun.spawn([binary.cli, ...(socket ? [`--socket=${socket}`] : []), ...args], {
    stdout: 'ignore',
    stderr: 'ignore',
    stdin: 'ignore',
  });
}
