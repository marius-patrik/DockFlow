# Keychain requirements (`keychain`) <!-- req:keychain-0001 -->

Status: partial (PRD §5.10); open gap: live passkey registration <!-- req:keychain-0002 -->
against a real relying party is awaiting verification. Panel id
`keychain` in the `PANEL_IDS` registry
(`packages/client/src/lib/layout/panel-ids.ts`).

## Purpose and scope <!-- req:keychain-0003 -->

Keychain is the password/passkey vault: client-side envelope crypto <!-- req:keychain-0004 -->
with zero-knowledge server storage, seven item types (login+TOTP,
passkey, OTP, card, identity, note, API/SSH key), and a virtual
passkey authenticator serving proxied Browser pages. Per-user API
keys for AI and media services belong here as direction (PRD §6).

## User-visible behaviour <!-- req:keychain-0005 -->

- Folders, tags, favourites, and trash; a generator with strength <!-- req:keychain-0006 -->
  estimation; Bitwarden/CSV import; encrypted export; OTP QR
  enrolment and scan; HIBP breach checks.
- Recovery key, auto-lock, and clipboard clearing after a copy. <!-- req:keychain-0007 -->
- Browser autofill and virtual-authenticator (ES256) ceremonies run <!-- req:keychain-0008 -->
  behind a confirmation dialog, through the browser/keychain trust
  boundary.
- Omnibar, toolbar, context-menu, and keybinding contributions <!-- req:keychain-0009 -->
  follow the shell systems; sensitive copies stay out of clipboard
  history.

## API, data, and persistence <!-- req:keychain-0010 -->

- Server procedures: the `keychain` tRPC router (vault, items, HIBP <!-- req:keychain-0011 -->
  k-anonymity checks through a server proxy). Secret-bearing MCP
  tools stay two-step confirmation-gated.
- The server stores ciphertext only: `keychain_vaults` (Argon2id <!-- req:keychain-0012 -->
  salt/params, wrapped vault key, recovery wrapping) and
  `keychain_items` (per-item XChaCha20-Poly1305 ciphertext with AAD
  binding to the client-generated item id). Item metadata — title,
  username, URLs — is plaintext for search, a documented trade-off.

## Configuration <!-- req:keychain-0013 -->

Preferences → Keychain: `keychain.autoLockMinutes` and <!-- req:keychain-0014 -->
`keychain.clipboardClearSeconds`; Browser autofill follows
`browser.keychainAutofill`.

## Invariants and security <!-- req:keychain-0015 -->

- Vault crypto runs client-side: Argon2id key-encryption key, <!-- req:keychain-0016 -->
  wrapped vault key, per-item XChaCha20-Poly1305 with AAD binding;
  the vault lock epoch invalidates stale unlocked state.
- Every secret release to a proxied page passes the trust boundary: <!-- req:keychain-0017 -->
  registered-frame source binding, panel-read page identity,
  rpId/autofill host validation, user confirmation, and
  origin-pinned responses.
- Breach checks send only a hash prefix (k-anonymity); plaintext <!-- req:keychain-0018 -->
  secrets stay out of logs, clipboard history, and server payloads.

## Verification <!-- req:keychain-0019 -->

`.dev/scripts/keychain-smoke.ts`, `.dev/scripts/keychain-bridge-smoke.ts`, <!-- req:keychain-0020 -->
`.dev/scripts/security-smoke.ts`, and `bun run verify`.

## Links <!-- req:keychain-0021 -->

- [PRD §5.10](../PRD.md) <!-- req:keychain-0022 -->
- Contracts: [browser/keychain trust boundary](browser-keychain-trust-boundary.md), <!-- req:keychain-0023 -->
  [passkeys](passkeys.md),
  [login 2FA](../requirements/login-2fa.md)
- Decisions: [0015 keychain crypto and virtual authenticator](../decisions/0015-keychain-client-crypto-virtual-authenticator.md), <!-- req:keychain-0024 -->
  [0014 Scramjet browser, deferred extension](../decisions/0014-scramjet-browser-deferred-extension.md),
  [0027 save queue and account epoch](../decisions/0027-async-ownership-save-queue-account-epoch.md)
