/** Strip credentials (userinfo) from a URL-like source identity. */
export function stripCredentials(source: string): string {
  return source.replace(/^([a-z][a-z0-9+.-]*:\/\/)[^/@\s]+@/i, '$1');
}
