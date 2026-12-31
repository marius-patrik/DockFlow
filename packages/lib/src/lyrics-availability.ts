/** Track-list lyrics badge verdict; best source named. */
export function lyricsAvailability(input: {
  synced?: boolean | undefined;
  plain?: boolean | undefined;
  embedded?: boolean | undefined;
  sidecar?: boolean | undefined;
}): { badge: 'synced' | 'plain' | 'none'; source: string | null } {
  if (input.synced) return { badge: 'synced', source: 'synced' };
  if (input.sidecar) return { badge: 'synced', source: 'sidecar' };
  if (input.embedded) return { badge: 'plain', source: 'embedded' };
  if (input.plain) return { badge: 'plain', source: 'plain' };
  return { badge: 'none', source: null };
}
