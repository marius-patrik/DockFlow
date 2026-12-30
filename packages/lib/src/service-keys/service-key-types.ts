/**
 * Per-user service keys (.agents/notes/requirements/service-keys.md): the
 * catalogue of services whose API key belongs to the account, stored
 * encrypted per user in the Keychain surface and decrypted only
 * server-side at call time. Adding a service is one catalogue entry
 * plus its consumer; storage, UI status and MCP gating are shared.
 */
export const SERVICE_KEY_SERVICES = [
  'ai-provider',
  'acoustid',
  'lastfm',
  'listenbrainz',
  'librefm',
  'opensubtitles',
] as const;
export type ServiceKeyService = (typeof SERVICE_KEY_SERVICES)[number];

export function isServiceKeyService(value: string): value is ServiceKeyService {
  return (SERVICE_KEY_SERVICES as readonly string[]).includes(value);
}

/** OpenAI-compatible AI providers the account key can target. */
export const AI_PROVIDER_PRESETS = [
  { id: 'openai', label: 'OpenAI', baseUrl: 'https://api.openai.com/v1' },
  { id: 'anthropic', label: 'Anthropic', baseUrl: 'https://api.anthropic.com/v1' },
  { id: 'openrouter', label: 'OpenRouter', baseUrl: 'https://openrouter.ai/api/v1' },
  { id: 'groq', label: 'Groq', baseUrl: 'https://api.groq.com/openai/v1' },
  { id: 'custom', label: 'Custom (OpenAI-compatible)', baseUrl: '' },
] as const;
export type AiProviderId = (typeof AI_PROVIDER_PRESETS)[number]['id'];

export interface AiProviderConfig {
  provider: AiProviderId;
  /** Resolved endpoint (preset or the custom URL), no trailing slash. */
  baseUrl: string;
  defaultModel: string | null;
}
