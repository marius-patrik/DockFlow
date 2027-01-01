export function isApiUrl(url: string): boolean {
  try {
    return /\/(api|trpc)(\/|$)/.test(new URL(url).pathname);
  } catch {
    return false;
  }
}
