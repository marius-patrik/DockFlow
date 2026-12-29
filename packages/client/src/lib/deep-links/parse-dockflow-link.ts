import {
  DEEP_LINK_MAX_INPUT_BYTES,
  DEEP_LINK_SECRET_PREFIXES,
  type DockflowLink,
} from './deep-link';

function decodeInput(encoded: string): Record<string, unknown> {
  if (encoded.length > DEEP_LINK_MAX_INPUT_BYTES) {
    throw new Error(`Link input exceeds ${DEEP_LINK_MAX_INPUT_BYTES} bytes`);
  }
  const base64 = encoded.replace(/-/g, '+').replace(/_/g, '/');
  const padded = base64.padEnd(Math.ceil(base64.length / 4) * 4, '=');
  let text: string;
  try {
    const binary = atob(padded);
    const bytes = Uint8Array.from(binary, (char) => char.charCodeAt(0));
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes);
  } catch {
    throw new Error('Link input is not valid base64url');
  }
  const parsed = JSON.parse(text) as unknown;
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    throw new Error('Link input must be a JSON object');
  }
  return parsed as Record<string, unknown>;
}

function coerceScalar(value: string): unknown {
  if (value === 'true') return true;
  if (value === 'false') return false;
  if (/^-?\d+(\.\d+)?$/.test(value)) return Number(value);
  return value;
}

/**
 * Parse a dockflow:// or /link/ URL. Throws with a readable reason on
 * unknown form, secret paths, oversized or malformed input — fail closed.
 */
export function parseDockflowLink(raw: string): DockflowLink {
  let url: URL;
  try {
    url = new URL(raw, 'https://dockflow.invalid');
  } catch {
    throw new Error('Not a valid link');
  }
  let form: DockflowLink['form'];
  let path: string;
  if (url.protocol === 'dockflow:' || url.protocol === 'web+dockflow:') {
    form = 'scheme';
    // dockflow://action/<path>, dockflow://<path>, and the web
    // client's web+dockflow:// spelling (registerProtocolHandler
    // only allows web+ schemes) — all resolve on the current host.
    const segments = [url.hostname, ...url.pathname.split('/').filter(Boolean)];
    if (segments[0] === 'action') segments.shift();
    path = decodeURIComponent(segments.join('/'));
  } else if (url.pathname.startsWith('/link/')) {
    form = url.hostname === 'dockflow.invalid' ? 'in-app' : 'https';
    path = decodeURIComponent(url.pathname.slice('/link/'.length));
  } else {
    throw new Error('Not a Dockflow link');
  }
  path = path.replace(/^\/+|\/+$/g, '');
  if (!/^[A-Za-z][A-Za-z0-9_]*(\.[A-Za-z][A-Za-z0-9_]*)+$/.test(path)) {
    throw new Error(`Link path "${path}" is not an action path`);
  }
  if (DEEP_LINK_SECRET_PREFIXES.some((prefix) => path.startsWith(prefix))) {
    throw new Error(`"${path}" is never linkable`);
  }
  const input: Record<string, unknown> = {};
  const encoded = url.searchParams.get('input');
  if (encoded !== null) Object.assign(input, decodeInput(encoded));
  for (const [key, value] of url.searchParams.entries()) {
    if (key !== 'input') input[key] = coerceScalar(value);
  }
  return { path, input, form };
}
