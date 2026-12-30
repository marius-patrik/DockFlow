/** Parse one SSDP M-SEARCH response into its description location. */
export function parseSsdpResponse(text: string): {
  location: string | null;
  server: string | null;
  searchTarget: string | null;
  usn: string | null;
} {
  const header = (name: string): string | null =>
    text.match(new RegExp(`^${name}:\\s*(.+)$`, 'im'))?.[1]?.trim() ?? null;
  return {
    location: header('location'),
    server: header('server'),
    searchTarget: header('st'),
    usn: header('usn'),
  };
}
