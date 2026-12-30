import {
  DEEP_LINK_MAX_INPUT_BYTES,
  DEEP_LINK_SECRET_PREFIXES,
  type DockflowLink,
} from './deep-link';

const FORBIDDEN_INPUT_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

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
  let parsed: unknown;
  try {
    parsed = JSON.parse(text) as unknown;
  } catch {
    throw new Error('Link input is not valid JSON');
  }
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

function decodePath(encoded: string): string {
  try {
    return decodeURIComponent(encoded);
  } catch {
    throw new Error('Link path is not valid percent-encoding');
  }
}

/**
 * Parse a dockflow:// or /link/ URL. Throws with a readable reason on
 * unknown form, secret paths, oversized or malformed input — fail closed.
 *
 * Host rule (PLAN row 26): scheme links carry no host at all. The only
 * accepted authority is the literal `action` marker
 * (`dockflow://action/<path>`, or the empty-authority
 * `dockflow:///action/<path>`); a hostname, credentials or a port in a
 * scheme link is refused by name instead of being silently dropped or
 * reinterpreted as an action path, so a link minted for another host
 * can never run against the current one. The HTTPS spelling names its
 * host, so when the caller passes `currentOrigin` (DeepLinkHost always
 * does: the active server's origin, else the serving origin) an HTTPS
 * link for any other origin is refused the same way.
 */
export function parseDockflowLink(raw: string, currentOrigin?: string): DockflowLink {
  if (!raw || /[\s\\]/.test(raw) || [...raw].some((char) => char.charCodeAt(0) < 0x20)) {
    throw new Error('Not a valid link');
  }
  let url: URL;
  try {
    url = new URL(raw, 'https://dockflow.invalid');
  } catch {
    throw new Error('Not a valid link');
  }
  if (url.hash) throw new Error('Link fragments are not supported');
  if (url.username || url.password) throw new Error('Links must not carry credentials');

  let form: DockflowLink['form'];
  let path: string;
  if (url.protocol === 'dockflow:' || url.protocol === 'web+dockflow:') {
    form = 'scheme';
    if (url.port) throw new Error('Scheme links must not carry a host or port');
    const segments = url.pathname.split('/').filter(Boolean);
    if (url.hostname === 'action') {
      path = decodePath(segments.join('/'));
    } else if (url.hostname === '' && segments[0] === 'action') {
      path = decodePath(segments.slice(1).join('/'));
    } else {
      throw new Error(
        `Scheme link carries host "${url.hostname}" — links resolve against the current host and must not name one`,
      );
    }
  } else if (
    (url.protocol === 'https:' || url.protocol === 'http:') &&
    url.pathname.startsWith('/link/')
  ) {
    form = url.hostname === 'dockflow.invalid' ? 'in-app' : 'https';
    if (form === 'https' && currentOrigin !== undefined) {
      let current: URL;
      try {
        current = new URL(currentOrigin);
      } catch {
        throw new Error('Current host origin is not valid');
      }
      if (url.origin !== current.origin) {
        throw new Error(
          `Link is for host "${url.host}", not the current host "${current.host}" — refused`,
        );
      }
    }
    path = decodePath(url.pathname.slice('/link/'.length));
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
  const seen = new Set<string>();
  for (const [key, value] of url.searchParams.entries()) {
    if (FORBIDDEN_INPUT_KEYS.has(key)) throw new Error(`Link input key "${key}" is not allowed`);
    if (seen.has(key)) throw new Error(`Link input key "${key}" is repeated`);
    seen.add(key);
    if (key === 'input') {
      for (const [nestedKey, nestedValue] of Object.entries(decodeInput(value))) {
        if (FORBIDDEN_INPUT_KEYS.has(nestedKey)) {
          throw new Error(`Link input key "${nestedKey}" is not allowed`);
        }
        if (seen.has(nestedKey)) throw new Error(`Link input key "${nestedKey}" is repeated`);
        seen.add(nestedKey);
        input[nestedKey] = nestedValue;
      }
    } else {
      input[key] = coerceScalar(value);
    }
  }
  return { path, input, form };
}
