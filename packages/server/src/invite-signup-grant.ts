export const INVITE_SIGNUP_GRANT_TTL_MS = 10 * 60 * 1000;

export interface InviteSignupGrant {
  email: string;
  tokenHash: string;
  expiresAt: number;
}

export const grants = new Map<string, InviteSignupGrant>();
