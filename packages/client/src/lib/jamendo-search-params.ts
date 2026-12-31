export function jamendoSearchParams(input: {
  clientId: string;
  query: string;
  limit: number;
  browse?: boolean | undefined;
}): URLSearchParams {
  const params = new URLSearchParams({
    client_id: input.clientId,
    format: 'json',
    limit: String(Math.max(1, Math.min(input.limit, 50))),
    audioformat: 'mp32',
    include: 'licenses',
  });
  if (input.browse || !input.query.trim()) params.set('order', 'popularity_total');
  else params.set('search', input.query.trim());
  return params;
}
