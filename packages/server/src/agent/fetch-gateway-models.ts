import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { fetchUpstream } from '../fetch-upstream';
import { gatewayHeaders } from './gateway-headers';
import type { GatewayModels } from './gateway-models';
import { litellmBaseUrl } from './litellm-base-url';

/** Proxy GET <gateway>/models; never throws, reports 'down' instead. */
export async function fetchGatewayModels(timeoutMs = 3000): Promise<GatewayModels> {
  try {
    // Loopback gateway: explicit allowLoopback policy, master key
    // stripped if a redirect leaves the gateway origin, body capped.
    const result = await fetchUpstream(`${litellmBaseUrl()}/models`, {
      headers: Object.entries(gatewayHeaders()),
      policy: { allowPrivateNetwork: true, allowLoopback: true },
      maxBytes: 4 * 1024 * 1024,
      timeoutMs,
    });
    if (result.status < 200 || result.status >= 300) return { gateway: 'down', models: [] };
    const data = JSON.parse(Buffer.from(result.body).toString('utf8')) as {
      data?: Array<{ id?: unknown }> | undefined;
    };
    const models = (data.data ?? [])
      .map((entry) => entry.id)
      .filter((id): id is string => typeof id === 'string');
    return { gateway: 'up', models };
  } catch (error) {
    ignoreCaughtError(
      'fetch gateway models',
      error,
      'malformed or absent input is an expected validation outcome',
    );
    return { gateway: 'down', models: [] };
  }
}
