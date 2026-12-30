/** Shape of a user style id; survives HTML before definitions load. */
export function isUserStyleId(id: unknown): id is string {
  return typeof id === 'string' && /^user-[a-z0-9][a-z0-9-]{0,60}$/.test(id);
}
