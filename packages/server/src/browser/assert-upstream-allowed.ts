import { assertUpstreamUrlAllowed } from '../assert-upstream-url-allowed';

/**
 * SSRF guard for upstream fetches (shared upstream-url policy):
 * http(s) only, metadata/link-local always blocked, private/loopback
 * blocked unless the user enabled browser.allowLocalNetwork (forwarded
 * as a header by the transport). DNS answers are checked per redirect
 * hop in upstreamFetch; a rebinding TOCTOU window remains (see
 * upstream-url.ts).
 */
export async function assertUpstreamAllowed(
  url: URL,
  options: { allowLocalNetwork?: boolean } = {},
): Promise<void> {
  await assertUpstreamUrlAllowed(url, {
    allowPrivateNetwork: options.allowLocalNetwork,
    allowLoopback: options.allowLocalNetwork,
  });
}
