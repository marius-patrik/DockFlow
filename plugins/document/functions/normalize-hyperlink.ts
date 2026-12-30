import { classifyHref } from './classify-href';
import {
  EMAIL_PATTERN,
  type HyperlinkInput,
  type NormalizedHyperlink,
  TARGET_FRAMES,
} from './links';
import { encodePathSegments } from './links-encode-path-segments';

function normalizeTargetFrame(raw: string | undefined): string | null {
  const value = (raw ?? '').trim();
  if (!value || value === '_self') return null;
  if ((TARGET_FRAMES as readonly string[]).includes(value)) return value;
  // Named frame: keep word characters only, capped.
  const named = value.replace(/[^\p{L}\p{N}_-]/gu, '').slice(0, 64);
  return named || null;
}

function normalizeFileHref(address: string): string | null {
  const value = address.trim();
  if (!value) return null;
  if (/^file:/i.test(value)) {
    try {
      return new URL(value).href;
    } catch {
      // Malformed file: URL typed by the user: not a link.
      return null;
    }
  }
  // Windows drive path: C:\Users\… or C:/Users/…
  const windows = /^([a-z]):[\\/](.*)$/i.exec(value);
  if (windows) {
    const rest = encodePathSegments(windows[2]!.replace(/\\/g, '/'));
    return `file:///${windows[1]!.toUpperCase()}:/${rest}`;
  }
  if (value.startsWith('\\\\')) {
    // UNC \\server\share\file
    const rest = encodePathSegments(value.slice(2).replace(/\\/g, '/'));
    return `file://${rest}`;
  }
  if (value.startsWith('/')) return `file://${encodePathSegments(value)}`;
  // Relative path stays relative (Word relative hyperlink).
  return encodePathSegments(value.replace(/\\/g, '/'));
}

function normalizeWebHref(address: string): string | null {
  let value = address.trim();
  if (!value) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(value)) {
    // Bare domain / www. gains https:// (Word behaviour).
    if (!/^[\w-]+(\.[\w-]+)+([/?#].*)?$/.test(value)) return null;
    value = `https://${value}`;
  }
  try {
    const url = new URL(value);
    if (!['http:', 'https:', 'ftp:'].includes(url.protocol)) return null;
    return url.href;
  } catch {
    // Malformed URL typed by the user: not a link.
    return null;
  }
}

/** Normalise an Insert Hyperlink input; the trust boundary for hrefs. */
export function normalizeHyperlink(input: HyperlinkInput): NormalizedHyperlink {
  const address = (input.address ?? '').trim();
  const kind = input.kind ?? classifyHref(address);
  const tooltip = (input.tooltip ?? '').trim().slice(0, 300) || null;
  const target = normalizeTargetFrame(input.targetFrame);
  const fail = (error: string): NormalizedHyperlink => ({
    ok: false,
    kind,
    href: '',
    displayText: (input.displayText ?? '').trim(),
    tooltip,
    target,
    error,
  });
  if (!address) return fail('Enter an address for the hyperlink.');
  if (/^(javascript|data|vbscript):/i.test(address)) {
    return fail('That link type is not allowed in a document.');
  }
  let href: string | null = null;
  let defaultDisplay = address;
  if (kind === 'web') {
    href = normalizeWebHref(address);
    if (!href) return fail('Enter a valid web address, such as https://example.com.');
    defaultDisplay = href;
  } else if (kind === 'email') {
    const email = address
      .replace(/^mailto:/i, '')
      .split('?')[0]!
      .trim();
    if (!EMAIL_PATTERN.test(email)) return fail('Enter a valid email address.');
    const subject = (input.subject ?? '').trim();
    href = `mailto:${email}${subject ? `?subject=${encodeURIComponent(subject)}` : ''}`;
    defaultDisplay = email;
  } else if (kind === 'file') {
    href = normalizeFileHref(address);
    if (!href) return fail('Enter a valid file path.');
  } else {
    const name = address.replace(/^#/, '').trim();
    if (!name || /\s/.test(name)) {
      return fail('Choose a bookmark or heading in this document.');
    }
    href = `#${name}`;
    defaultDisplay = name;
  }
  return {
    ok: true,
    kind,
    href,
    displayText: (input.displayText ?? '').trim() || defaultDisplay,
    tooltip,
    target,
    error: null,
  };
}
