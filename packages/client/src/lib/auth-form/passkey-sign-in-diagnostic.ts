/**
 * Passkey sign-in diagnostic (PLAN row 63, verify passkey sign-in on
 * desktop). The sign-in button only renders where the ceremony can
 * run; when the server has passkeys configured but this page cannot
 * use them, the dialog says why instead of the button silently
 * vanishing — the common case is opening Dockflow at an address the
 * passkey was not enrolled from (passkeys bind to the RP ID, so the
 * ceremony only runs on the configured origins). A server without
 * passkeys stays silent here: enrolment readiness in Sign-in
 * security explains that state where the user went looking for it.
 * Pure over injected facts so it is unit-testable without a browser.
 */
export interface PasskeySignInFacts {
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

export type PasskeySignInDiagnostic =
  { kind: 'origin-mismatch'; origins: string[] } | { kind: 'unsupported' };

export function passkeySignInDiagnostic(facts: PasskeySignInFacts): PasskeySignInDiagnostic | null {
  if (!facts.configLoaded || !facts.serverConfigured) return null;
  const ceremonyOrigins = facts.ceremonyOrigins
    .map((origin) => origin.replace(/\/+$/, ''))
    .filter(Boolean);
  if (ceremonyOrigins.length === 0) return null;
  const currentOrigin = facts.currentOrigin.replace(/\/+$/, '');
  if (!ceremonyOrigins.includes(currentOrigin)) {
    return { kind: 'origin-mismatch', origins: ceremonyOrigins };
  }
  if (!facts.isSecureContext || !facts.hasPublicKeyCredential) {
    return { kind: 'unsupported' };
  }
  return null;
}
