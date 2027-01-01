import { resolveAiProviderConfig } from '@dockflow/plugin-keychain/functions/service-keys/resolve-ai-provider-config';
import { getServiceKey } from '../keychain/get-service-key';
import { litellmBaseUrl } from './litellm-base-url';

export interface ResolvedAiProvider {
  name: string;
  baseURL: string;
  apiKey: string | undefined;
  /** user-key: the account's own provider key; gateway: LiteLLM. */
  source: 'user-key' | 'gateway';
  defaultModel: string | null;
}

/**
 * Which AI endpoint serves this account (.agents/requirements/
 * service-keys.md): the account's own provider key from Keychain
 * service keys when saved, else the host LiteLLM gateway with its
 * master key. A stored key whose config no longer validates falls
 * back to the gateway rather than breaking chat.
 */
export async function resolveAiProvider(userId: string): Promise<ResolvedAiProvider> {
  const stored = userId ? await getServiceKey(userId, 'ai-provider') : null;
  if (stored) {
    try {
      const config = resolveAiProviderConfig(stored.config);
      return {
        name: config.provider,
        baseURL: config.baseUrl,
        apiKey: stored.value,
        source: 'user-key',
        defaultModel: config.defaultModel,
      };
    } catch {
      // Invalid stored config: gateway route below stays available.
    }
  }
  return {
    name: 'litellm',
    baseURL: litellmBaseUrl(),
    apiKey: process.env.LITELLM_MASTER_KEY,
    source: 'gateway',
    defaultModel: null,
  };
}
