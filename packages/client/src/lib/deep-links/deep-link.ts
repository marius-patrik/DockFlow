/**
 * Deep links (PLAN row 81, plan custom-links.md): one canonical target,
 * `dockflow://action/<path>?<input>` and `https://<host>/link/<path>`
 * spellings, no host in the scheme form — links resolve against the
 * current host. Secrets never ride in links.
 */
export interface DockflowLink {
  path: string;
  input: Record<string, unknown>;
  form: 'scheme' | 'https' | 'in-app';
}

export const DEEP_LINK_MAX_INPUT_BYTES = 8 * 1024;
export const DEEP_LINK_SECRET_PREFIXES = ['keychain.', 'githubAuth.'] as const;
