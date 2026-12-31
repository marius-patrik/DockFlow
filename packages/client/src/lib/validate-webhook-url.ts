import { METADATA_HOSTS } from '@dockflow/plugin-music/functions/music-automation';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';

/**
 * Webhook target validation. LAN addresses are allowed (subscription
 * management is host-access gated, and home automation lives on the
 * LAN); embedded credentials and cloud-metadata endpoints are not.
 */
export function validateWebhookUrl(
  raw: string,
): { ok: true; url: string } | { ok: false; error: string } {
  let url: URL;
  try {
    url = new URL(raw.trim());
  } catch (error) {
    ignoreCaughtError(
      'validate webhook url',
      error,
      'an unparseable URL is the invalid-input outcome',
    );
    return { ok: false, error: 'Not a valid URL' };
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') {
    return { ok: false, error: 'Webhook URL must be http or https' };
  }
  if (url.username || url.password) {
    return { ok: false, error: 'Webhook URL must not embed credentials' };
  }
  if (METADATA_HOSTS.has(url.hostname.toLowerCase())) {
    return { ok: false, error: 'Webhook URL host is not allowed' };
  }
  return { ok: true, url: url.href };
}
