/** Wikidata entity -> Commons image filename (P18) + English Wikipedia title. */
export function parseWikidataArtist(
  json: unknown,
  wikidataId: string,
): {
  imageFile: string | null;
  wikipediaTitle: string | null;
} {
  const entity = (json as { entities?: Record<string, Record<string, unknown>> } | null)
    ?.entities?.[wikidataId];
  const claims = (entity?.claims ?? {}) as Record<
    string,
    { mainsnak?: { datavalue?: { value?: unknown } } }[]
  >;
  const imageValue = claims.P18?.[0]?.mainsnak?.datavalue?.value;
  const sitelinks = (entity?.sitelinks ?? {}) as Record<string, { title?: string }>;
  return {
    imageFile: typeof imageValue === 'string' ? imageValue : null,
    wikipediaTitle: sitelinks.enwiki?.title ?? null,
  };
}
