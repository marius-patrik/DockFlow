# Passkey support (WebAuthn) — plan

Status: implemented 2026-12-28 — the maintainer approved D1 (install
`@better-auth/passkey@1.7.32`) + D2.1 (env RP ID/origin). PLAN BACKLOG rows 111-112 (enrol/verify on desktop, optional): RP config also derives from the deployment's single https
trusted origin (desktop Tailscale Serve origin enables passkeys with
zero extra env) or a localhost PUBLIC_URL, explicit env validated
fail-closed (`packages/server/src/resolve-passkey-config.ts`); the client
shows passkey UI only on origins the ceremony accepts. Enrol +
verify ceremony on the desktop origin outstanding.
2FA (TOTP + backup codes) is implemented on `agent/login-polish`
(`.agents/notes/plans/login-2fa.md`); this plan stacks on that branch
(`agent/passkey-plan`) and covers passkeys only.

## Feasibility verdict

Feasible with Better Auth, one new dependency: **`@better-auth/passkey`**
(official plugin, SimpleWebAuthn underneath; not in the installed
`better-auth@^1.7.32` package — its plugin list has no passkey).
Per the standing dependency rule this install is the maintainer's decision
(D1 below); everything else in this plan is ready to build the
moment he says go. Hand-rolling WebAuthn verification from the
keychain's cbor-x/noble pieces was considered and rejected:
attestation/assertion verification is exactly the code that must
not be bespoke.

## Decisions for the maintainer

- **D1 Dependency**: install `@better-auth/passkey` (recommended;
  official, tracks Better Auth releases, SimpleWebAuthn-verified)
  vs hand-rolled (rejected above) vs defer passkeys entirely.
- **D2 RP ID / origin strategy** (the hard one): a passkey is bound
  to one RP ID (registrable domain). Dockflow today is reached at
  `http://127.0.0.1:5173` (tunnel) and
  `https://host.example.ts.net:8443` (Tailscale Serve). Passkeys
  enrolled under one host do not work on the other, and neither is
  a stable public domain. Options:
  1. **Env-configured, off until set** (recommended): plugin only
     registers when `PASSKEY_RP_ID` + `PASSKEY_ORIGIN` are set;
     UI hides passkey affordances otherwise (feature detection
     helper already landed, see slice 0). Enrol on the ts.net
     origin now, re-enrol when a real domain exists.
  2. Hardcode ts.net RP ID now (works today, breaks on domain move,
     wrong for anyone else running Dockflow — violates anyone-app).
  3. Wait for a production domain before shipping any passkey UI.
- **D3 Role**: passkey as primary passwordless sign-in
  (recommended; phishing-resistant, user-verifying) **and** as a
  second-factor alternative at the TOTP step, vs second-factor
  only. Primary is what the plugin's `signIn.passkey` does.
- **D4 Registration**: session-required enrolment only
  (recommended; `registration.requireSession` default true) vs
  passkey-first sign-up (`requireSession: false` + `resolveUser`)
  — passkey-first needs an account-recovery story first (no mail
  sender yet), so defer.
- **D5 Conditional UI**: autofill passkeys from the email field
  (`autocomplete="email webauthn"` + `signIn.passkey({autoFill})`
  on dialog open, gated on
  `PublicKeyCredential.isConditionalMediationAvailable()`).
  Recommended on; it is the lowest-friction sign-in.

## Contract (build against this once D1/D2 are approved)

### Server (`packages/server/src/auth.ts`)

- `passkey({ rpID, rpName: 'Dockflow', origin })` added to
  `plugins` beside `twoFactor`, only when env config present (D2.1);
  `origin` accepts the trusted-origins list (exact origins only,
  never request-derived).
- Rate limits: `/passkey/*` verify routes in `rateLimit.customRules`
  at the same strictness as TOTP verify (60s / 10).
- Schema (`packages/client/src/db/auth-schema.ts`): `passkey` table per plugin —
  id PK, name?, publicKey, userId FK cascade, credentialID,
  counter, deviceType, backedUp, transports?, createdAt, aaguid?.
  Additive; merge step `db:push`.
- Algorithms: plugin defaults (EdDSA/ES256/RS256); no custom
  `supportedAlgorithmIDs` without a reason.

### Client (`packages/client/src/lib/auth-client.ts`)

- `passkeyClient()` from `@better-auth/passkey/client`;
  export `passkey` alongside `twoFactor`.
- Sign-in dialog (`AuthControls.tsx`): "Sign in with a passkey"
  button (shown only when support helper says yes **and** server
  reports passkeys enabled), conditional-UI autofill on open (D5),
  error copy through `auth-error-message.ts` (cancelled ceremony
  is not an error state — silent return to form).
- Enrolment: rename `TwoFactorDialog` → "Sign-in security" with
  sections TOTP / Passkeys / Backup codes. Passkeys section:
  list (`listUserPasskeys`, label = name or
  `getAuthenticatorName(aaguid)` or "Passkey"), add
  (`addPasskey({ name })`, name prompt defaulting to device
  guess), delete (confirm; warn if it is the only credential and
  no password/TOTP fallback exists).
- i18n EN/CS/SK for every new string, same change.

### Interaction with 2FA

- Passkey sign-in with user verification satisfies MFA on its own;
  TOTP step does not follow a passkey sign-in (plugin session is
  established directly). Password sign-in still hits the TOTP
  step when enabled. At the TOTP step, "Use a passkey instead"
  offered when the account has one (D3).
- Disabling TOTP / deleting last passkey / regenerating backup
  codes stay password-gated as today.

### Anyone-app / self-hosting

- No hardcoded host anywhere: RP ID/origin from env, feature
  hidden when unset, docs in `.env.example` + setup checklist.
  Tauri build: WebAuthn in the webview needs the same RP ID as
  the served origin — verify during slice 3; until then passkey
  UI is web-origin only and detection helper hides it in Tauri
  if `PublicKeyCredential` is absent.

## Slices

0. **Done in this branch**: plan + `passkey-support.ts` pure
   detection helper (secure context + `PublicKeyCredential` +
   conditional mediation) with unit tests; no UI, no dependency.
1. Install `@better-auth/passkey` (D1), server plugin + schema +
   `db:push`, client plugin; enrol + sign-in happy path headless
   with Chrome virtual authenticator (CDP
   `WebAuthn.addVirtualAuthenticator`) against a test account.
2. Sign-in security dialog: list/add/delete, labels, i18n,
   screenshot check EN/CS/SK.
3. Conditional UI autofill, TOTP-step passkey alternative,
   Tauri detection check, rate-limit verification, docs/what's-new.

## Verification

- Unit: support helper (slice 0), error-copy mapping.
- Headless: virtual-authenticator enrol → sign out → passkey
  sign-in → session; wrong-origin rejection; cancelled ceremony
  returns to form without error banner.
- Health + hard-reload after merge; `db:push` additive only.
