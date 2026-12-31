import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { ADVANCED_HEADERS, type AdvancedOpenOptions } from './video-streaming';

export function normalizeAdvancedOpen(input: {
  headers?: Record<string, string> | null | undefined;
  referrer?: string | null | undefined;
  cookie?: string | null | undefined;
  userAgent?: string | null | undefined;
  proxyUrl?: string | null | undefined;
  username?: string | null | undefined;
  password?: string | null | undefined;
}): AdvancedOpenOptions {
  const headers: Record<string, string> = {};
  const put = (name: string, value: string | null | undefined) => {
    if (value && !/[\r\n]/.test(value)) headers[name] = value.slice(0, 1024);
  };
  for (const [key, value] of Object.entries(input.headers ?? {})) {
    const name = key.toLowerCase();
    if (ADVANCED_HEADERS.has(name)) put(name, value);
  }
  put('referer', input.referrer);
  put('cookie', input.cookie);
  put('user-agent', input.userAgent);
  let proxyUrl: string | null = null;
  if (input.proxyUrl?.trim()) {
    try {
      const url = new URL(input.proxyUrl.trim());
      if (['http:', 'https:', 'socks5:', 'socks5h:'].includes(url.protocol)) {
        proxyUrl = url.toString();
      }
    } catch (error) {
      ignoreCaughtError(
        'parse proxy url',
        error,
        'an unparseable URL is the invalid-input outcome',
      );
      proxyUrl = null;
    }
  }
  return {
    headers,
    proxyUrl,
    username: input.username?.trim() ? input.username.trim().slice(0, 256) : null,
    hasPassword: Boolean(input.password),
  };
}
