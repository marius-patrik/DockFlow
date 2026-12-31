import type { ExplicitLabel } from './music-privacy';

/** Provider metadata wins; title/album markers are the fallback. */
export function explicitLabel(input: {
  title?: string | undefined;
  album?: string | undefined;
  providerExplicitness?: string | null | undefined;
}): ExplicitLabel {
  const provider = (input.providerExplicitness ?? '').toLowerCase();
  if (provider === 'explicit') return 'explicit';
  if (provider === 'cleaned' || provider === 'clean') return 'clean';
  const haystack = `${input.title ?? ''} ${input.album ?? ''}`;
  if (/[([]\s*explicit\s*[)\]]/i.test(haystack) || /\bexplicit version\b/i.test(haystack)) {
    return 'explicit';
  }
  if (/[([]\s*clean\s*[)\]]/i.test(haystack) || /\bclean version\b/i.test(haystack)) {
    return 'clean';
  }
  return null;
}
