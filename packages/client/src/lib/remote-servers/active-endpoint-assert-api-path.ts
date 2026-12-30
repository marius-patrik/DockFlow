export function assertApiPath(path: string): void {
  // Fail closed: only same-server absolute paths may be re-pointed.
  // Absolute or protocol-relative URLs would leak the session cookie
  // (credentials: 'include') to a third party.
  if (!path.startsWith('/') || path.startsWith('//')) {
    throw new Error(`endpoint path must be an absolute path, got: ${path}`);
  }
}
