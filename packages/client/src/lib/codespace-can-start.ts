/** A stopped/archived codespace can start; a running one can stop. */
export function codespaceCanStart(state: string): boolean {
  return state === 'Shutdown' || state === 'Archived' || state === 'Created';
}
