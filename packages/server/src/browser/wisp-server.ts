/// <reference path="../untyped-packages.d.ts" />
import { blocklistRegexes } from '@dockflow/plugin-browser/functions/browser-blocklist';
import { server as wispServer } from '@mercuryworkshop/wisp-js/server';

interface WispServerModule {
  ServerConnection: new (
    ws: unknown,
    path: string,
    options?: { wisp_version?: number },
  ) => { setup: () => Promise<void>; run: () => Promise<void> };
  options: {
    hostname_blacklist: RegExp[] | null;
    allow_private_ips: boolean;
    allow_loopback_ips: boolean;
    allow_direct_ip: boolean;
    wisp_motd: string | null;
  };
}
export const wisp = wispServer as WispServerModule;
wisp.options.wisp_motd = 'Dockflow browser wisp endpoint';
wisp.options.allow_private_ips = false;
wisp.options.allow_loopback_ips = false;

/**
 * wisp-js options are process-global, so they are fixed strict and NEVER
 * mutated per connection (audit 2026-12-27, security #5: last connection
 * used to win, letting one user's allowLocalNetwork relax another's
 * guard). Per-request policy lives in the fetch/WS transport
 * (assertUpstreamAllowed); the wisp endpoint therefore cannot reach
 * private/loopback addresses even when browser.allowLocalNetwork is on,
 * and ad/tracker blocking is always on at this layer.
 */
wisp.options.hostname_blacklist = blocklistRegexes();
