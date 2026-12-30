/**
 * Remote/Tailscale smoke: binary detection, status shape, procedure +
 * MCP projection presence. Never logs in or mutates a real tailnet.
 */
import { parseTailscaleStatus } from '@dockflow/lib/tailscale/parse-tailscale-status';
import { remoteRouter } from '../../packages/server/src/remote';
import { findTailscaleBinary } from '../../packages/server/src/tailscale/find-tailscale-binary';
import { parseTailscaleStatus } from '../../plugins/remote/functions/tailscale/parse-tailscale-status';

const checks: Array<[string, boolean]> = [];
const binary = findTailscaleBinary();
checks.push(['binary detection returns shape or null', binary === null || Boolean(binary.cli)]);
const parsed = parseTailscaleStatus({ BackendState: 'NeedsLogin', AuthURL: 'https://x' });
checks.push(['needs-login parse', parsed.needsLogin && parsed.authUrl === 'https://x']);
const procedures = Object.keys(
  (remoteRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'tailscaleStatus',
  'tailscaleInstall',
  'tailscaleUp',
  'tailscaleLoginUrl',
  'tailscaleServe',
  'tailscaleFunnel',
  'tailscalePing',
  'tailscaleSetExitNode',
  'peerToSshHost',
  'tailscaleNetcheck',
  'tailscaleWhois',
  'taildropSend',
  'taildropWaiting',
  'taildropReceive',
  'tailscaleSetRoutes',
  'tailscaleAdvertiseExitNode',
  'tailscaleDnsStatus',
  'tailscaleServeMapping',
  'tailscaleAccounts',
  'tailscaleSwitchAccount',
  'tailscaleLockStatus',
  'tailscaleBugReport',
]) {
  checks.push([`procedure ${name}`, procedures.includes(name)]);
}
let failed = 0;
for (const [name, ok] of checks) {
  console.log(`${ok ? 'ok' : 'FAIL'} ${name}`);
  if (!ok) failed++;
}
console.log(
  binary ? `binary: ${binary.cli} (${binary.mode})` : 'binary: none (honest status path)',
);
if (failed) process.exit(1);
console.log('remote-smoke all ok');
