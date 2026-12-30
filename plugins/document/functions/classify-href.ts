import { EMAIL_PATTERN, type HyperlinkKind } from './links';

export function classifyHref(href: string): HyperlinkKind {
  const trimmed = href.trim();
  if (trimmed.startsWith('#')) return 'place';
  if (/^mailto:/i.test(trimmed)) return 'email';
  if (/^file:/i.test(trimmed)) return 'file';
  if (/^[a-z]:[\\/]/i.test(trimmed) || trimmed.startsWith('\\\\')) return 'file';
  if (EMAIL_PATTERN.test(trimmed)) return 'email';
  return 'web';
}
