/** Workspace trust master switch; VS Code default on. */
export function resolveWorkspaceTrustEnabled(value: unknown): boolean {
  return value !== false;
}
