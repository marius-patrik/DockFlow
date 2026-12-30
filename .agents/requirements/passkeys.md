# Passkey support (WebAuthn)

Status: implemented. This file is the module contract code links to;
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

## Maintainer run sheet (desktop)

1. On the desktop, open `https://desktop.taildbbf82.ts.net:8443`
   (the Tailscale Serve origin; passkeys bind to this RP ID, so the
   ceremony runs at this address, not at `127.0.0.1`).
2. Sign in with email/password, open the account menu, then
   **Sign-in security → Passkeys → Add passkey**, name it, and
   complete the Windows Hello (or authenticator) prompt. The dialog
   confirms "Passkey added" and lists it.
3. Sign out from the account menu.
4. Choose **Sign in**, then **Sign in with a passkey**, and approve
   the Windows Hello prompt. Landing back in the signed-in shell
   verifies the row; email/password remains available throughout.
5. If the passkey button is absent, the dialog names the address
   passkey sign-in works at — open that exact origin. If sign-in
   says the passkey is not registered on this server, sign in with
   email and add it again from Sign-in security at that origin.

## Contract

### Server (`packages/server/src/auth.ts`)

- `passkey({ rpID, rpName: 'Dockflow', origin })` sits in `plugins`
  beside `twoFactor`, registered only when RP config resolves;
  `origin` is the trusted-origins list (exact origins only, never
  request-derived). Enrolment is session-required; there is no
  passkey-first sign-up.
- Rate limits: `/passkey/verify-authentication` and
  `/passkey/verify-registration` at 60s / 10,
  `/passkey/generate-authenticate-options` at 60s / 20, in
  `rateLimit.customRules`.
- Schema (`packages/client/src/db/auth-schema.ts`): `passkey` table
  per plugin — id PK, name?, publicKey, userId FK cascade,
  credentialID, counter, deviceType, backedUp, transports?,
  createdAt, aaguid?. Additive.
- Algorithms: plugin defaults (EdDSA/ES256/RS256).

### Client (`packages/client/src/lib/auth-client.ts`)

- `passkeyClient()` from `@better-auth/passkey/client`; `passkey`
  exports alongside `twoFactor`.
- Sign-in dialog: "Sign in with a passkey" button (shown only when
  the support helper says yes **and** the server reports passkeys
  enabled), conditional-UI autofill from the email field
  (`autocomplete="email webauthn"` + `signIn.passkey({ autoFill })`
  on dialog open, gated on
  `PublicKeyCredential.isConditionalMediationAvailable()`), error
  copy through the ceremony-outcome mapping (a cancelled ceremony
  is not an error state — silent return to form).
- Enrolment: the "Sign-in security" dialog carries TOTP / Passkeys /
  Backup codes sections. Passkeys lists (`listUserPasskeys`, label
  = name or `getAuthenticatorName(aaguid)` or "Passkey"), adds
  (`addPasskey({ name })`, name prompt defaulting to device guess)
  and deletes with confirm.
- i18n EN/CS/SK for every string, same change.

### Interaction with 2FA

- Passkey sign-in with user verification satisfies MFA on its own;
  the TOTP step does not follow a passkey sign-in (the plugin
  session is established directly). Password sign-in still hits the
  TOTP step when enabled, and "Use a passkey instead" is offered
  there when the account has one.
- Disabling TOTP / deleting the last passkey / regenerating backup
  codes stay password-gated.

### Anyone-app / self-hosting

- No hardcoded host anywhere: RP ID/origin from env or the single
  trusted origin, passkey UI hidden when unconfigured, docs in
  `.env.example` + setup checklist. Passkey UI is web-origin only;
  the detection helper hides it where `PublicKeyCredential` is
  absent (including a webview without WebAuthn).

## Verification

- Unit: support helper (`passkey-support.ts` — secure context +
  `PublicKeyCredential` + conditional mediation), error-copy
  mapping.
- Headless: `bun run test:passkey` — virtual-authenticator enrol →
  sign out → passkey sign-in → session, against the real API.
- Maintainer desktop enrolment + sign-in per the run sheet above
  (optional, issue #255).
