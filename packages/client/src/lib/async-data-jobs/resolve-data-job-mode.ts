/**
 * Which run modes the workspace/account export + erasure surfaces
 * offer, from `general.dataJobMode` (Preferences → General). The
 * server procedures exist in both shapes for every operation —
 * immediate (`workspaces.exportData`, `workspaces.erase`,
 * `admin.eraseMyAccount`) and background jobs
 * (`workspaces.exportDataAsync`, `workspaces.eraseAsync`,
 * `admin.eraseMyAccountAsync`) — so the setting only chooses what
 * the UI offers; it never changes what the server allows. Unknown
 * or missing values fall back to offering both.
 */
export type DataJobMode = 'both' | 'immediate' | 'background';

export function resolveDataJobMode(value: unknown): DataJobMode {
  return value === 'immediate' || value === 'background' ? value : 'both';
}
