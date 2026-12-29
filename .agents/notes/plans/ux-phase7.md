# UX programme phase 7 — sign-in / sign-up form

Contract for the phase-7 slice of `.agents/notes/UX-IMPROVEMENTS.md` (§17 P0
auth form, §3 P0 error states, §4 P0 error copy, §8 P0 accessible
names). Positive statements of what the system does. Styling/UX is the
priority programme (Patrik 2026-12-27); the form works through the
shared systems (theme vars, i18n `t()` with EN defaults, custom
tooltips, one account control) with no profile special cases and no
new dependencies.

## Inline validation

- Validation is pure logic in `src/lib/auth-form/` (one function per
  file): `validateAuthEmail`, `validateAuthPassword`,
  `estimatePasswordStrength`, `authErrorMessage`. The dialog renders
  what the pure functions return; agents and tests exercise the same
  functions.
- Email: required, trimmed, one `@`, dotted domain, no spaces. The
  message names the fix ("Enter an email address like name@example.com").
- Password: required always; on sign-up at least 8 characters (the
  Better Auth minimum), stated before submit as a hint, enforced
  inline. Sign-in never blocks on length rules a legacy password
  might not meet.
- Errors appear per field on blur and on submit, clear as the user
  fixes the field, and are wired with `aria-invalid` +
  `aria-describedby`; the form-level error is `role="alert"`.
  Submit stays enabled once both fields have content so the inline
  messages are reachable instead of a silently disabled button;
  empty fields keep it disabled.

## Password field

- Show/hide toggle (animated Eye/EyeOff, `aria-pressed`, accessible
  name, custom tooltip) on both modes.
- Caps Lock hint appears while typing with Caps Lock on
  (`getModifierState('CapsLock')` on keydown/keyup), announced
  politely, gone when Caps Lock turns off or the field blurs.
- Sign-up shows a four-segment strength estimate (length, variety,
  common-password denylist) with a text label — colour is never the
  only signal. The estimator is a lightweight client echo; the
  server remains the authority on acceptance.
- `autoComplete` stays `email` / `current-password` /
  `new-password` / `name`, so password managers and paste work
  unchanged. Email input keeps `inputMode="email"`, no autocapitalise
  or autocorrect.

## Honest errors

- `authErrorMessage` maps server error codes/messages to copy that
  distinguishes wrong credentials, existing account, weak password,
  rate limiting and network failure — without revealing whether an
  account exists for a sign-in attempt ("Email or password is
  incorrect"). Unknown errors keep the server message.
- Switching mode clears the form-level error and field errors;
  closing the dialog clears the password and errors, keeps the email
  for the next attempt.

## Verification

- `.dev/tests/unit/auth-form.test.ts`: email/password validation matrix,
  strength ordering (common < long passphrase), error mapping incl.
  no-account-existence leak.
- Biome clean on touched files; bun build syntax check.
- Boxes in `.agents/notes/UX-IMPROVEMENTS.md` flip only for the verified
  sub-items, with the evidence named in the same change.

Status 2026-12-27: built and unit-tested; headless screenshot and
full typecheck pending a quieter VM, as with phases 3–6.
