/**
 * Passkey enrolment readiness (PLAN TODO row 62, enrol passkey on
 * desktop). Enrolment needs four facts to line up: the server has
 * passkeys configured, this page is a secure context, the browser
 * exposes WebAuthn, and this origin is one the ceremony accepts
 * (passkeys bind to the RP ID, so enrolment on any other origin
 * would fail in the browser). Each unready state explains itself
 * in the dialog instead of the passkey section silently vanishing,
 * so a desktop enrolment attempt always says what to fix. Pure
 * over injected facts so it is unit-testable without a browser.
 */
export interface PasskeyEnrolFacts {
  /** Server config query has answered. */
  configLoaded: boolean;
  /** Server has an RP ID/origin configured. */
  serverConfigured: boolean;
  /** Origins the ceremony accepts, from the server. */
  ceremonyOrigins: string[];
  /** `window.location.origin` of this page. */
  currentOrigin: string;
  isSecureContext: boolean;
  hasPublicKeyCredential: boolean;
}

export type PasskeyEnrolReadiness =
  | { kind: 'ready' }
  | {
      kind: 'checking' | 'server-off' | 'insecure' | 'unsupported' | 'origin-mismatch';
      message: string;
    };

export function passkeyEnrolReadiness(facts: PasskeyEnrolFacts): PasskeyEnrolReadiness {
  if (!facts.configLoaded) {
    return { kind: 'checking', message: 'Checking passkey availability…' };
  }
  const ceremonyOrigins = facts.ceremonyOrigins
    .map((origin) => origin.replace(/\/+$/, ''))
    .filter(Boolean);
  const currentOrigin = facts.currentOrigin.replace(/\/+$/, '');
  if (!facts.serverConfigured || ceremonyOrigins.length === 0) {
    return {
      kind: 'server-off',
      message:
        'Passkeys are not configured on this server yet. Set PASSKEY_RP_ID and PASSKEY_ORIGIN, or serve Dockflow from a single https origin so they derive automatically.',
    };
  }
  if (!facts.isSecureContext) {
    return {
      kind: 'insecure',
      message: `Passkeys need a secure page. Open Dockflow over https (this page is ${currentOrigin}) to add one.`,
    };
  }
  if (!facts.hasPublicKeyCredential) {
    return {
      kind: 'unsupported',
      message:
        'This browser does not support passkeys. Try a current Chrome, Edge, Safari or Firefox to add one.',
    };
  }
  if (!ceremonyOrigins.includes(currentOrigin)) {
    const accepted = ceremonyOrigins.join(', ');
    return {
      kind: 'origin-mismatch',
      message: `Passkeys for this server enrol from ${accepted}. Open Dockflow at that address to add one — this page is ${currentOrigin}.`,
    };
  }
  return { kind: 'ready' };
}
