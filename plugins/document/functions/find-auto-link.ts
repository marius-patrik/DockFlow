import { EMAIL_PATTERN, type HyperlinkKind } from './links';
import { normalizeHyperlink } from './normalize-hyperlink';

/**
 * Auto-hyperlink candidate: a URL or email at the end of typed text
 * (Word autoformats it when the following space/punctuation lands).
 */
export function findAutoLink(
  text: string,
): { from: number; to: number; href: string; kind: HyperlinkKind } | null {
  const match = /(?:^|\s)(\S+)$/.exec(text);
  if (!match) return null;
  const token = match[1]!.replace(/[.,;:!?)\]]+$/, '');
  if (!token) return null;
  const from = text.length - match[1]!.length;
  const isUrl =
    /^(https?:\/\/|ftp:\/\/|www\.)[^\s]+$/i.test(token) ||
    /^[\w-]+(\.[\w-]+)+([/?#]\S*)?$/.test(token);
  if (isUrl && token.includes('.')) {
    const normalized = normalizeHyperlink({ kind: 'web', address: token });
    if (normalized.ok) return { from, to: from + token.length, href: normalized.href, kind: 'web' };
  }
  if (EMAIL_PATTERN.test(token)) {
    return { from, to: from + token.length, href: `mailto:${token}`, kind: 'email' };
  }
  return null;
}
