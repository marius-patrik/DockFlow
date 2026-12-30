/** Parse a CC licence URL/name into a short badge + deed link. */
export function ccLicenceBadge(
  value: string | null | undefined,
): { badge: string; url: string } | null {
  if (!value) return null;
  const match = value.match(
    /creativecommons\.org\/licenses\/(by(?:-nc)?(?:-nd|-sa)?|zero)\/([\d.]+)/i,
  );
  if (match) {
    return {
      badge: `CC ${match[1]?.toUpperCase()} ${match[2]}`,
      url: `https://creativecommons.org/licenses/${match[1]?.toLowerCase()}/${match[2]}/`,
    };
  }
  const named = value.match(/\bCC\s?(BY(?:-NC)?(?:-ND|-SA)?|0)\s?([\d.]+)?/i);
  if (named) {
    const kind = named[1]?.toLowerCase() === '0' ? 'zero' : named[1]?.toLowerCase();
    const version = named[2] ?? '4.0';
    return {
      badge: `CC ${named[1]?.toUpperCase()} ${version}`,
      url:
        kind === 'zero'
          ? 'https://creativecommons.org/publicdomain/zero/1.0/'
          : `https://creativecommons.org/licenses/${kind}/${version}/`,
    };
  }
  return null;
}
