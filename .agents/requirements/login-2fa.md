# Login flow polish + two-factor authentication <!-- req:login-2fa-0001 -->

Status: implemented. This file is the module contract code links to; parity state and open clauses live in the owning requirements checklist. Email/password flow, TOTP + backup codes. <!-- req:login-2fa-0002 -->

## Goal <!-- req:login-2fa-0003 -->

Production-grade email/password flow: confirm-password on sign-up, <!-- req:login-2fa-0004 -->
real password-strength feedback (zxcvbn), and two-factor
authentication (TOTP + backup codes) with a passkey path planned.

## Contracts <!-- req:login-2fa-0005 -->

### Sign-up form (`AuthDialog`, `packages/client/src/components/AuthControls.tsx`) <!-- req:login-2fa-0006 -->

- Fields: name (optional), email, password, **confirm password**. <!-- req:login-2fa-0007 -->
- Confirm validation is a pure function <!-- req:login-2fa-0008 -->
  `validateAuthConfirmPassword(password, confirm)` in
  `packages/client/src/lib/auth-form/` (one function per file, unit-tested):
  empty → "Repeat your password."; mismatch → "Passwords do not
  match." Inline error + form-error summary + focus-first-error,
  same pattern as email/password. Confirm field clears on close and
  on mode switch; `autoComplete="new-password"`.
- Strength meter: four segments + label, backed by **zxcvbn** <!-- req:login-2fa-0009 -->
  (`@zxcvbn-ts/core`, already a dependency; shared scorer in
  `plugins/keychain/functions/keychain-crypto/password-strength.ts`). Loaded lazily
  when the sign-up form first shows a password, so the shell bundle
  does not carry zxcvbn; until it loads, the lightweight estimator
  (`estimate-password-strength.ts`) renders. Warning/suggestion text
  from zxcvbn shows under the meter. Score mapping zxcvbn 0–4 →
  segments 0–3 (`min(score, 3)`), labels Weak/Fair/Good/Strong.
  The server stays the acceptance authority (min length 8, stated
  inline; sign-in never blocks on length client-side).

### Two-factor (TOTP + backup codes) — Better Auth plugin <!-- req:login-2fa-0010 -->

Better Auth ships `twoFactor` in the installed package <!-- req:login-2fa-0011 -->
(`better-auth/plugins`, client `better-auth/client/plugins`), so no
new dependency.

- Server (`packages/server/src/auth.ts`): `plugins: [twoFactor({ issuer: <!-- req:login-2fa-0012 -->
  'Dockflow' })]`. TOTP + backup codes on; email OTP off (no mail
  sender configured — enabling it would fake a channel).
- Schema (`packages/server/src/db/auth-schema.ts`): `user.two_factor_enabled` <!-- req:login-2fa-0013 -->
  boolean default false; `two_factor` table (id, secret,
  backup_codes, user_id FK cascade, verified,
  failed_verification_count, locked_until) per the plugin schema.
  **Merge step: `db:push`** (additive only; existing accounts get
  `two_factor_enabled = false`).
- Client (`packages/client/src/lib/auth-client.ts`): `twoFactorClient()` plugin; <!-- req:login-2fa-0014 -->
  `authClient.twoFactor.{enable,disable,verifyTotp,
  verifyBackupCode,generateBackupCodes}`.
- Sign-in: when `signIn.email` returns `twoFactorRedirect`, the <!-- req:login-2fa-0015 -->
  dialog switches to a code step (6-digit TOTP, `autocomplete=
  "one-time-code"`, inputMode numeric) with a "Use a backup code"
  fallback. Wrong code → inline error, stays on the step; cancel
  returns to sign-in with password cleared. Session is only
  established after verification (plugin guarantee).
- Enrollment: account menu → "Two-factor authentication" opens <!-- req:login-2fa-0016 -->
  `TwoFactorDialog` (`packages/client/src/components/TwoFactorDialog.tsx`):
  - Off: explain, confirm account password → `enable` returns <!-- req:login-2fa-0017 -->
    TOTP URI + backup codes → QR code (existing `qrcode` dep,
    lazy) + manual secret + backup codes shown once with copy →
    enter a code to verify → enabled.
  - On: status, regenerate backup codes (password-gated), disable <!-- req:login-2fa-0018 -->
    (password-gated).
- Rate limiting: Better Auth `rateLimit` enabled on auth routes <!-- req:login-2fa-0019 -->
  (window 60s, max 20; sign-in stricter via custom rules if the
  installed version supports per-path rules — verified at build).

### Passkeys — planned, not in this slice <!-- req:login-2fa-0020 -->

`@better-auth/passkey` is a separate package (dependency decision <!-- req:login-2fa-0021 -->
for the maintainer) and WebAuthn needs a stable RP ID + HTTPS origin:
`host.example.ts.net` works for the tailnet client, `127.0.0.1`
is a secure context for local dev, but RP ID must match the origin
host, so passkeys enrolled on one origin do not work on the other.
Plan when approved: install `@better-auth/passkey`, `passkey`
table, conditional-UI autofill on the sign-in email field,
"Sign in with a passkey" button, enrollment in the same
TwoFactorDialog renamed "Sign-in security", passkey as a second
factor alternative to TOTP. Keychain virtual passkeys are a
different surface and stay separate.

### Out of scope / honest gaps <!-- req:login-2fa-0022 -->

- Password reset by email: no mail sender configured; the dialog <!-- req:login-2fa-0023 -->
  does not fake a "forgot password" flow. Needs an email provider
  decision (keys in `.env`, never chat).
- Email verification on sign-up: same mail-sender blocker. <!-- req:login-2fa-0024 -->
- Social sign-in (GitHub/Google/Apple) unchanged; 2FA applies to <!-- req:login-2fa-0025 -->
  email/password sign-in (provider accounts keep provider MFA).

## Verification <!-- req:login-2fa-0026 -->

- Unit: confirm-password validation, strength mapping, auth error <!-- req:login-2fa-0027 -->
  copy for 2FA codes.
- Headless: sign-up mismatch error, strength meter segments, <!-- req:login-2fa-0028 -->
  sign-in → TOTP step with a test account enrolled via API
  (otpauth-generated code), backup-code fallback.
- Health + hard-reload note after merge; `db:push` on merge. <!-- req:login-2fa-0029 -->
