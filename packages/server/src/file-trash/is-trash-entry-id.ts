/** Entry ids are server-minted; anything else never reaches the FS. */
export function isTrashEntryId(value: unknown): value is string {
  return typeof value === 'string' && /^[a-z0-9]+-[a-z0-9]{8,32}$/.test(value);
}
