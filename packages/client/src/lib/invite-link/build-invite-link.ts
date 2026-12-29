/** Workspace invite link (PLAN row 61): `<origin>/?invite=<token>`. */
export function buildInviteLink(origin: string, token: string): string {
  return `${origin.replace(/\/+$/, '')}/?invite=${encodeURIComponent(token)}`;
}
