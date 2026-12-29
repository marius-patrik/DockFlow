import type { AiProviderConfig } from './service-key-types';

/** Shape stored in `service_keys.config` for the AI provider. */
export function aiProviderConfigRecord(config: AiProviderConfig): Record<string, unknown> {
  return {
    provider: config.provider,
    ...(config.provider === 'custom' ? { baseUrl: config.baseUrl } : {}),
    ...(config.defaultModel ? { defaultModel: config.defaultModel } : {}),
  };
}
