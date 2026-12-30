import { SAFE_SCHEMES } from './links';

export function isSafeHref(href: string): boolean {
  const trimmed = href.trim();
  if (trimmed.startsWith('#')) return true;
  const scheme = /^([a-z][a-z0-9+.-]*:)/i.exec(trimmed)?.[1]?.toLowerCase();
  if (!scheme) return true; // relative path
  return SAFE_SCHEMES.includes(scheme);
}
