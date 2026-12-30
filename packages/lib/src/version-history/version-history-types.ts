/** One kept version of a document/diagram/profile (UX §12). */
export interface VersionEntry {
  /** ISO timestamp the version was saved. */
  at: string;
  /** Human label (document/diagram/profile name at save time). */
  label: string;
  /** The restorable payload (document state, diagram code, settings). */
  payload: unknown;
}

export const MAX_VERSIONS = 20;
/** Payloads larger than this are not kept (localStorage quota guard). */
export const MAX_VERSION_PAYLOAD_CHARS = 512_000;
