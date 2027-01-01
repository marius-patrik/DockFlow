/** True for tRPC endpoint URLs whose 200 bodies must be inspected. */
export function isTrpcUrl(url: string): boolean {
  try {
    return new URL(url).pathname.includes('/trpc');
  } catch {
    return url.includes('/trpc');
  }
}
