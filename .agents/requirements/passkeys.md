# Passkey support (WebAuthn) <!-- req:passkeys-0001 -->

Status: implemented. This file is the module contract code links to; <!-- req:passkeys-0002 -->
parity state and open clauses live in the owning requirements
checklist ([auth.md](auth.md)). Passkeys run on
`@better-auth/passkey@1.7.32` (official Better Auth plugin,
SimpleWebAuthn underneath). RP ID/origin come from explicit env
validated fail-closed, or derive from the deployment's single https
trusted origin / localhost `PUBLIC_URL`
(`packages/server/src/resolve-passkey-config.ts`); the client shows
passkey UI only on origins the ceremony accepts and explains itself
when the server has passkeys but the page cannot use them
(`passkey-sign-in-diagnostic.ts`, EN/CS/SK). The ceremony is proven
agent-side: `bun run test:passkey`
(`.dev/scripts/passkey-ceremony-e2e.ts`, wired into verify's headless
section) spawns the real API on a localhost origin, enrols a resident
passkey with a Chrome virtual authenticator, signs out, signs back in
with the passkey alone and deletes the throwaway account. Remaining:
the maintainer's own enrolment + sign-in on the desktop origin
(optional, issue #255).

## Maintainer run sheet (desktop) <!-- req:passkeys-0003 -->

1. On the desktop, open `https://desktop.taildbbf82.ts.net:8443` <!-- req:passkeys-0004 -->
   (the Tailscale Serve origin; passkeys bind to this RP ID, so the
   ceremony runs at this address, not at `127.0.0.1`).
2. Sign in with email/password, open the account menu, then <!-- req:passkeys-0005 -->
   **Sign-in security → Passkeys → Add passkey**, name it, and
   complete the Windows Hello (or authenticator) prompt. The dialog
   confirms "Passkey added" and lists it.
3. Sign out from the account menu. <!-- req:passkeys-0006 -->
4. Choose **Sign in**, then **Sign in with a passkey**, and approve <!-- req:passkeys-0007 -->
   the Windows Hello prompt. Landing back in the signed-in shell
   verifies the row; email/password remains available throughout.
5. If the passkey button is absent, the dialog names the address <!-- req:passkeys-0008 -->
   passkey sign-in works at — open that exact origin. If sign-in
   says the passkey is not registered on this server, sign in with
   email and add it again from Sign-in security at that origin.

## Contract <!-- req:passkeys-0009 -->

### Server (`packages/server/src/auth.ts`) <!-- req:passkeys-0010 -->

- `passkey({ rpID, rpName: 'Dockflow', origin })` sits in `plugins` <!-- req:passkeys-0011 -->
  beside `twoFactor`, registered only when RP config resolves;
  `origin` is the trusted-origins list (exact origins only, never
  request-derived). Enrolment is session-required; there is no
  passkey-first sign-up.
- Rate limits: `/passkey/verify-authentication` and <!-- req:passkeys-0012 -->
  `/passkey/verify-registration` at 60s / 10,
  `/passkey/generate-authenticate-options` at 60s / 20, in
  `rateLimit.customRules`.
- Schema (`packages/server/src/db/auth-schema.ts`): `passkey` table <!-- req:passkeys-0013 -->
  per plugin — id PK, name?, publicKey, userId FK cascade,
  credentialID, counter, deviceType, backedUp, transports?,
  createdAt, aaguid?. Additive.
- Algorithms: plugin defaults (EdDSA/ES256/RS256). <!-- req:passkeys-0014 -->

### Client (`packages/client/src/lib/auth-client.ts`) <!-- req:passkeys-0015 -->

- `passkeyClient()` from `@better-auth/passkey/client`; `passkey` <!-- req:passkeys-0016 -->
  exports alongside `twoFactor`.
- Sign-in dialog: "Sign in with a passkey" button (shown only when <!-- req:passkeys-0017 -->
  the support helper says yes **and** the server reports passkeys
  enabled), conditional-UI autofill from the email field
  (`autocomplete="email webauthn"` + `signIn.passkey({ autoFill })`
  on dialog open, gated on
  `PublicKeyCredential.isConditionalMediationAvailable()`), error
  copy through the ceremony-outcome mapping (a cancelled ceremony
  is not an error state — silent return to form).
- Enrolment: the "Sign-in security" dialog carries TOTP / Passkeys / <!-- req:passkeys-0018 -->
  Backup codes sections. Passkeys lists (`listUserPasskeys`, label
  = name or `getAuthenticatorName(aaguid)` or "Passkey"), adds
  (`addPasskey({ name })`, name prompt defaulting to device guess)
  and deletes with confirm.
- i18n EN/CS/SK for every string, same change. <!-- req:passkeys-0019 -->

### Interaction with 2FA <!-- req:passkeys-0020 -->

- Passkey sign-in with user verification satisfies MFA on its own; <!-- req:passkeys-0021 -->
  the TOTP step does not follow a passkey sign-in (the plugin
  session is established directly). Password sign-in still hits the
  TOTP step when enabled, and "Use a passkey instead" is offered
  there when the account has one.
- Disabling TOTP / deleting the last passkey / regenerating backup <!-- req:passkeys-0022 -->
  codes stay password-gated.

### Anyone-app / self-hosting <!-- req:passkeys-0023 -->

- No hardcoded host anywhere: RP ID/origin from env or the single <!-- req:passkeys-0024 -->
  trusted origin, passkey UI hidden when unconfigured, docs in
  `.env.example` + setup checklist. Passkey UI is web-origin only;
  the detection helper hides it where `PublicKeyCredential` is
  absent (including a webview without WebAuthn).

## Verification <!-- req:passkeys-0025 -->

- Unit: support helper (`passkey-support.ts` — secure context + <!-- req:passkeys-0026 -->
  `PublicKeyCredential` + conditional mediation), error-copy
  mapping.
- Headless: `bun run test:passkey` — virtual-authenticator enrol → <!-- req:passkeys-0027 -->
  sign out → passkey sign-in → session, against the real API.
- Maintainer desktop enrolment + sign-in per the run sheet above <!-- req:passkeys-0028 -->
  (optional, issue #255).
