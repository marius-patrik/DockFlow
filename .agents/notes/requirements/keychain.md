# Keychain requirements (`keychain`)

Status: partial (PRD §5.10); open gap: live passkey registration
against a real relying party is awaiting verification. Panel id
`keychain` in the `PANEL_IDS` registry
(`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope

Keychain is the password/passkey vault: client-side envelope crypto
with zero-knowledge server storage, seven item types (login+TOTP,
passkey, OTP, card, identity, note, API/SSH key), and a virtual
passkey authenticator serving proxied Browser pages. Per-user API
keys for AI and media services belong here as direction (PRD §6).

## User-visible behaviour

- Folders, tags, favourites, and trash; a generator with strength
  estimation; Bitwarden/CSV import; encrypted export; OTP QR
  enrolment and scan; HIBP breach checks.
- Recovery key, auto-lock, and clipboard clearing after a copy.
- Browser autofill and virtual-authenticator (ES256) ceremonies run
  behind a confirmation dialog, through the browser/keychain trust
  boundary.
- Omnibar, toolbar, context-menu, and keybinding contributions
  follow the shell systems; sensitive copies stay out of clipboard
  history.

## API, data, and persistence

- Server procedures: the `keychain` tRPC router (vault, items, HIBP
  k-anonymity checks through a server proxy). Secret-bearing MCP
  tools stay two-step confirmation-gated.
- The server stores ciphertext only: `keychain_vaults` (Argon2id
  salt/params, wrapped vault key, recovery wrapping) and
  `keychain_items` (per-item XChaCha20-Poly1305 ciphertext with AAD
  binding to the client-generated item id). Item metadata — title,
  username, URLs — is plaintext for search, a documented trade-off.

## Configuration

Preferences → Keychain: `keychain.autoLockMinutes` and
`keychain.clipboardClearSeconds`; Browser autofill follows
`browser.keychainAutofill`.

## Invariants and security

- Vault crypto runs client-side: Argon2id key-encryption key,
  wrapped vault key, per-item XChaCha20-Poly1305 with AAD binding;
  the vault lock epoch invalidates stale unlocked state.
- Every secret release to a proxied page passes the trust boundary:
  registered-frame source binding, panel-read page identity,
  rpId/autofill host validation, user confirmation, and
  origin-pinned responses.
- Breach checks send only a hash prefix (k-anonymity); plaintext
  secrets stay out of logs, clipboard history, and server payloads.

## Verification

`.dev/scripts/keychain-smoke.ts`, `.dev/scripts/keychain-bridge-smoke.ts`,
`.dev/scripts/security-smoke.ts`, and `bun run verify`.

## Links

- [PRD §5.10](../../PRD.md)
- Plans: [browser/keychain trust boundary](../plans/browser-keychain-trust-boundary.md),
  [passkeys](../plans/passkeys.md),
  [login 2FA](../requirements/login-2fa.md)
- Decisions: [0015 keychain crypto and virtual authenticator](../decisions/0015-keychain-client-crypto-virtual-authenticator.md),
  [0014 Scramjet browser, deferred extension](../decisions/0014-scramjet-browser-deferred-extension.md),
  [0027 save queue and account epoch](../decisions/0027-async-ownership-save-queue-account-epoch.md)
