# Security policy

Dockflow is in active development. Security fixes land on `dev` (the
integration branch) and reach `main` through promotion; there are no
maintained release branches to backport to.

## Reporting a vulnerability

Please report vulnerabilities privately, not in a public issue:

- Use GitHub's private vulnerability reporting for this repository
  (Security tab → "Report a vulnerability"), or

- if that is unavailable, open an issue that says only that you have a
  security report and how to reach you --- no details, no proof of
  concept in public.

Include what you found, how to reproduce it, and the commit or version
you tested. You will get an acknowledgement once the report is read;
please give a reasonable window to fix before public disclosure.

## Scope notes

- Dockflow is self-hosted: each install runs its own server and
  database. Reports about a specific deployment's configuration (exposed
  ports, weak credentials, missing TLS) belong with that deployment's
  operator.

- Unsigned desktop builds are the current default until signing
  certificates are configured; verify release assets against the
  published `SHA256SUMS` and build provenance attestations.

- Secrets split by owner: `.env` holds server secrets only (auth secret,
  database URL, provider credentials the server itself uses); per-user
  API keys and passwords live in the Keychain, encrypted per user ---
  the server stores ciphertext plus list metadata, never the plaintext
  vault contents.

- Sign-in today: email/password, passkeys (WebAuthn, enrolled per user),
  and GitHub (OAuth app, personal access token, or the `gh` CLI device
  flow). Google and Apple sign-in are deferred in the current deployment
  and stay disabled until their server credentials are configured in
  `.env`.

- Never commit secrets or `.env` values. If you find a committed secret,
  report it privately as above so it can be rotated.
