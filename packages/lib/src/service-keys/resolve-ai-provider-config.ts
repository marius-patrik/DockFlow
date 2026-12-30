import { AI_PROVIDER_PRESETS, type AiProviderConfig } from './service-key-types';

function isLoopbackHost(hostname: string): boolean {
  return hostname === 'localhost' || hostname === '127.0.0.1' || hostname === '::1';
}

/**
 * Validate + resolve the non-secret AI config stored beside the key.
 * Base URLs must be https (the key rides in the Authorization header),
 * with plain http allowed only to a loopback gateway the user runs.
 * Junk-tolerant: unknown keys drop, a missing provider means OpenAI.
 */
export function resolveAiProviderConfig(config: unknown): AiProviderConfig {
  const record = (config ?? {}) as Record<string, unknown>;
  const providerId = typeof record.provider === 'string' ? record.provider : 'openai';
  const preset = AI_PROVIDER_PRESETS.find((entry) => entry.id === providerId);
  if (!preset) throw new Error(`Unknown AI provider: ${providerId}`);
  const customUrl = typeof record.baseUrl === 'string' ? record.baseUrl.trim() : '';
  const rawUrl = preset.id === 'custom' ? customUrl : preset.baseUrl;
  if (!rawUrl) throw new Error('A custom AI provider needs its base URL.');
  let url: URL;
  try {
    url = new URL(rawUrl);
  } catch {
    throw new Error(`AI provider base URL is not a valid URL: ${rawUrl}`);
  }
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && isLoopbackHost(url.hostname))) {
    throw new Error('AI provider base URL must be https (http only for a local gateway).');
  }
  if (url.username || url.password) {
    throw new Error('AI provider base URL must not embed credentials.');
  }
  const defaultModel =
    typeof record.defaultModel === 'string' && record.defaultModel.trim()
      ? record.defaultModel.trim().slice(0, 200)
      : null;
  return { provider: preset.id, baseUrl: rawUrl.replace(/\/+$/, ''), defaultModel };
}
