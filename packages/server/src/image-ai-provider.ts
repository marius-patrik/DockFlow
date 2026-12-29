/**
 * Image AI provider wiring (row 67): BYO-key hosted or local
 * OpenAI-compatible image generation, configured by the operator —
 * never a bundled key, never a faked result. With no provider
 * configured the local deterministic engines (image-ai.ts) are the
 * baseline and the status says so plainly.
 *
 * Configuration (server env; per-user keys belong in Keychain and are
 * injected by the host, `.env` holds server secrets only):
 *   DOCKFLOW_IMAGE_AI_BASE_URL  e.g. https://api.openai.com/v1
 *                               or http://127.0.0.1:11434/v1 (local)
 *   DOCKFLOW_IMAGE_AI_MODEL     provider model id
 *   DOCKFLOW_IMAGE_AI_API_KEY   BYO key (optional for local servers)
 */
import { fetchUpstream } from './fetch-upstream';

export interface ImageAiProviderStatus {
  provider: 'local' | 'openai-compatible';
  configured: boolean;
  model: string | null;
  baseUrl: string | null;
  detail: string;
}

type Env = Record<string, string | undefined>;

export function imageAiProviderStatus(env: Env = process.env): ImageAiProviderStatus {
  const baseUrl = env.DOCKFLOW_IMAGE_AI_BASE_URL?.trim() || null;
  const model = env.DOCKFLOW_IMAGE_AI_MODEL?.trim() || null;
  if (!baseUrl || !model) {
    return {
      provider: 'local',
      configured: false,
      model,
      baseUrl,
      detail:
        'No hosted/local image AI provider configured (set DOCKFLOW_IMAGE_AI_BASE_URL and DOCKFLOW_IMAGE_AI_MODEL); local deterministic engines are active.',
    };
  }
  let url: URL;
  try {
    url = new URL(baseUrl);
  } catch {
    return {
      provider: 'local',
      configured: false,
      model,
      baseUrl,
      detail: `DOCKFLOW_IMAGE_AI_BASE_URL is not a valid URL: ${baseUrl}`,
    };
  }
  const localHost = ['127.0.0.1', 'localhost', '::1'].includes(url.hostname);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && localHost)) {
    return {
      provider: 'local',
      configured: false,
      model,
      baseUrl,
      detail: 'Image AI provider base URL must be https (http only for a local server).',
    };
  }
  return {
    provider: 'openai-compatible',
    configured: true,
    model,
    baseUrl: baseUrl.replace(/\/+$/, ''),
    detail: localHost
      ? `Local image AI provider ${model} at ${baseUrl}.`
      : `Hosted image AI provider ${model} (BYO key${env.DOCKFLOW_IMAGE_AI_API_KEY ? '' : ' — DOCKFLOW_IMAGE_AI_API_KEY not set'}).`,
  };
}

/**
 * Generate one image through the configured provider. Fail-closed:
 * unconfigured, HTTP errors and malformed responses throw naming the
 * cause; the caller decides whether to fall back to local engines.
 * The destination is operator-configured (server env), so the shared
 * upstream fetch runs with private/loopback allowed for local
 * providers; credentials still strip on origin-changing redirects.
 */
export async function generateImageWithProvider(
  prompt: string,
  env: Env = process.env,
  fetchFn: typeof fetchUpstream = fetchUpstream,
): Promise<{ png: Buffer; model: string }> {
  const status = imageAiProviderStatus(env);
  if (!status.configured || !status.baseUrl || !status.model) {
    throw new Error(status.detail);
  }
  const headers: [string, string][] = [['content-type', 'application/json']];
  if (env.DOCKFLOW_IMAGE_AI_API_KEY) {
    headers.push(['authorization', `Bearer ${env.DOCKFLOW_IMAGE_AI_API_KEY}`]);
  }
  const response = await fetchFn(`${status.baseUrl}/images/generations`, {
    method: 'POST',
    headers,
    body: new TextEncoder().encode(
      JSON.stringify({ model: status.model, prompt, response_format: 'b64_json', n: 1 }),
    ),
    policy: { allowPrivateNetwork: true, allowLoopback: true },
    maxBytes: 64 * 1024 * 1024,
    timeoutMs: 120_000,
  });
  if (response.status < 200 || response.status >= 300) {
    throw new Error(
      `Image AI provider returned HTTP ${response.status} for model ${status.model}.`,
    );
  }
  const body = JSON.parse(new TextDecoder().decode(response.body)) as {
    data?: { b64_json?: string }[];
  };
  const b64 = body.data?.[0]?.b64_json;
  if (!b64) throw new Error('Image AI provider response carried no image data (b64_json).');
  return { png: Buffer.from(b64, 'base64'), model: status.model };
}
