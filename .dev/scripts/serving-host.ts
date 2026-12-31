/**
 * Serving-host pure logic + probe CLI.
 *
 * Two operator concerns share this module so they stay unit-testable
 * without a live host:
 *
 * 1. Reaching the serving host from the agent VM. The VM reaches the
 *    tailnet through a proxy on port 3130 of the egress-proxy host:
 *    `DOCKFLOW_TAILNET_PROXY` wins when set, otherwise the proxy is
 *    derived from the `HTTPS_PROXY` host with the port replaced by
 *    3130. `probe` runs `curl -x <proxy:3130> <url>` through it.
 * 2. The e2e seed guard (`.dev/scripts/ci-seed-e2e.ts`): seeding a
 *    known-password, host-access account is an explicit operator
 *    action. It requires `--apply`, a non-localhost (live) target
 *    also requires `--confirm-live-host`, and unknown flags refuse.
 *    Nothing in the serving path seeds automatically.
 *
 * Usage:
 *   bun .dev/scripts/serving-host.ts proxy
 *   bun .dev/scripts/serving-host.ts probe [url]
 */
import { deriveTailnetProxy } from './derive-tailnet-proxy';
import { probeCurlArgs } from './probe-curl-args';

export const TAILNET_PROXY_PORT = 3130;

export type ServingEnv = Record<string, string | undefined>;

export interface SeedE2eGuard {
  apply: true;
  confirmLiveHost: boolean;
  live: boolean;
  hosts: string[];
}

export const SEED_E2E_USAGE =
  'usage: ci-seed-e2e.ts --apply [--confirm-live-host] ' +
  '(seeding is explicit; a non-localhost target also needs --confirm-live-host)';

if (import.meta.main) {
  const [command, urlArg, ...extra] = process.argv.slice(2);
  if (command === 'proxy' && !urlArg) {
    const proxy = deriveTailnetProxy(process.env);
    if (!proxy) {
      console.error(
        'serving-host: no tailnet proxy route — set DOCKFLOW_TAILNET_PROXY, ' +
          'or HTTPS_PROXY so its host can be reused on port 3130',
      );
      process.exit(2);
    }
    console.log(proxy);
  } else if (command === 'probe' && extra.length === 0) {
    const proxy = deriveTailnetProxy(process.env);
    if (!proxy) {
      console.error(
        'serving-host: no tailnet proxy route — set DOCKFLOW_TAILNET_PROXY, ' +
          'or HTTPS_PROXY so its host can be reused on port 3130',
      );
      process.exit(2);
    }
    const url = urlArg ?? process.env.DOCKFLOW_SERVING_URL;
    if (!url) {
      console.error('serving-host: probe needs a URL argument or DOCKFLOW_SERVING_URL');
      process.exit(2);
    }
    const proc = Bun.spawn(['curl', ...probeCurlArgs(proxy, url)], {
      stdout: 'inherit',
      stderr: 'inherit',
    });
    process.exit(await proc.exited);
  } else {
    console.error('usage: serving-host.ts <proxy|probe [url]>');
    process.exit(2);
  }
}
