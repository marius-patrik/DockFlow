/** Fragment parameters (`#access_token=...`, OAuth implicit flow). */
export function fragmentParams(hash: string): URLSearchParams | null {
  if (!hash || hash === '#') return null;
  const body = hash.slice(1);
  if (!body.includes('=')) return null;
  return new URLSearchParams(body);
}
