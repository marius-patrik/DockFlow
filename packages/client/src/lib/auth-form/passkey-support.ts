/**
 * Passkey (WebAuthn) capability detection for the sign-in UI
 * (.agents/notes/requirements/passkeys.md slice 0). Pure over an injected
 * environment so it is unit-testable without a browser; the
 * dialog passes the real `window` facts. Server enablement
 * (RP ID/origin configured) is a separate gate — both must pass
 * before any passkey affordance renders.
 */
export interface PasskeyEnvironment {
  isSecureContext: boolean;
  hasPublicKeyCredential: boolean;
  conditionalMediationAvailable: boolean;
}

export interface PasskeySupport {
  /** Ceremonies can run at all (button + enrolment). */
  supported: boolean;
  /** Conditional UI autofill can run (email-field passkeys). */
  conditionalUi: boolean;
}

export function passkeySupport(env: PasskeyEnvironment): PasskeySupport {
  const supported = env.isSecureContext && env.hasPublicKeyCredential;
  return {
    supported,
    conditionalUi: supported && env.conditionalMediationAvailable,
  };
}
