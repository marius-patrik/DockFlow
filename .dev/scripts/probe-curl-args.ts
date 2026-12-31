/** curl arguments probing `url` through the tailnet proxy. */
export function probeCurlArgs(proxy: string, url: string): string[] {
  return ['-fsS', '--max-time', '10', '-x', proxy, url];
}
