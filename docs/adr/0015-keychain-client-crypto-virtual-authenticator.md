# ADR-0015: Keychain: client-side envelope crypto + virtual passkey authenticator

- Status: Accepted 2026-12-27
- Date: 2026-12-27 (backfilled from AGENTS.md/README/git history)

## Context

Full keychain management: passwords, passkeys, OTPs, cards, identities, notes, API/SSH keys — with passkeys usable inside the Browser tab. simplewebauthn is RP-side (wrong tool); WebCrypto lacks Argon2id/XChaCha20.

## Decision

Zero-knowledge client crypto: Argon2id KEK → wrapped vault key → per-item XChaCha20-Poly1305 (AAD-bound) via @noble/ciphers+hashes; recovery key, auto-lock, HIBP k-anonymity. otpauth for TOTP, qrcode+jsqr for QR, zxcvbn-ts for strength. Virtual authenticator: ES256, fmt-`none` attestation (cbor-x), DER assertion signing, persisted counter, confirmation dialog, injected via `navigator.credentials` override in proxied pages. Metadata plaintext for search (trade-off).

## Consequences

Server stores ciphertext only — the one exception to server-processing (ADR-0017). Smoke-verified incl. wrong-RP rejection; real-RP registration untested live. Metadata leakage is documented, not hidden.
