export function archiveSearchParams(input: {
  query: string;
  collection?: string | undefined;
  limit: number;
  browse?: boolean | undefined;
}): URLSearchParams {
  const terms = ['mediatype:(audio)'];
  if (input.collection && input.collection !== 'audio') {
    terms.push(`collection:(${input.collection})`);
  }
  const q = input.query.trim();
  if (q) terms.push(`(${q.replace(/[()"]/g, ' ')})`);
  const params = new URLSearchParams({
    q: terms.join(' AND '),
    rows: String(Math.max(1, Math.min(input.limit, 50))),
    page: '1',
    output: 'json',
  });
  for (const field of [
    'identifier',
    'title',
    'creator',
    'date',
    'downloads',
    'licenseurl',
    'collection',
  ]) {
    params.append('fl[]', field);
  }
  // Relevance is Archive's default; explicit 'score' sort is rejected.
  if (input.browse || !q) params.append('sort[]', 'downloads desc');
  return params;
}
