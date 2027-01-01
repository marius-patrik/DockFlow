/** Canonical owner-email configuration: DOCKFLOW_OWNER_EMAIL only. */
export function configuredOwnerEmail(): string | null {
  return process.env.DOCKFLOW_OWNER_EMAIL?.trim().toLowerCase() || null;
}
