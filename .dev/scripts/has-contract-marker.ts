const CONTRACT_MARKER = /^\s*--\s*contract:/im;

/** True when the migration carries its contract justification. */
export function hasContractMarker(sql: string): boolean {
  return CONTRACT_MARKER.test(sql);
}
