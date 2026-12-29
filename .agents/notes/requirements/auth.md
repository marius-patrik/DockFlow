---
title: Auth requirements
status: implemented for email/password, TOTP, passkeys, and GitHub device flow + PAT; Google/Apple deferred
updated: 2026-12-29
---

# Auth

Status: implemented for email/password, two-factor, passkey sign-in,
and the GitHub `gh` device flow plus personal-access-token option
(PRD §7). The GitHub own-OAuth-app option is separate TODO work;
Google sign-in and Apple sign-in are deferred direction, enabled by
host configuration when they land.

## Purpose

Access is gated by the host's login: anyone running Dockflow signs in
to their own server, and every account's data, settings, and secrets
stay separate. Social sign-in uses the services' APIs, not only
authentication.

## Behaviour and interfaces

- Email/password sign-in (Better Auth) is live, with session gating on
  every surface including the terminal WebSocket. One account control
  lives in the sidebar footer, with the host selector in its menu.
- The global sign-in dialog validates inline per field, offers
  show/hide password, a caps-lock hint, confirm-password on sign-up,
  and a zxcvbn-backed strength meter; server errors map to honest
  copy without revealing whether an account exists. The server is the
  acceptance authority (minimum password length 8, stated inline).
- Two-factor authentication (TOTP plus backup codes) runs through the
  Better Auth `twoFactor` plugin.
- Passkey sign-in is built on `@better-auth/passkey`; enrolment is
  each user's optional action. RP configuration derives from the
  deployment's trusted HTTPS origin or a localhost `PUBLIC_URL`, with
  explicit env validated fail-closed; the client shows passkey UI
  only on origins the ceremony accepts.
- GitHub connection supports all options: the `gh` CLI device flow
  is live with no OAuth app needed and stays a supported option
  alongside the personal-access-token option (also live) and an own
  OAuth app (separate TODO). The device-flow option is
  host-configurable: `DOCKFLOW_GITHUB_DEVICE_FLOW=off` disables it
  (status reports `deviceFlowEnabled=false`, start fails closed),
  `GH_BIN` moves the binary, `GITHUB_DEVICE_SCOPES` replaces the
  extra scopes requested, and `GITHUB_DEFAULT_HOSTNAME` sets the
  connect dialog's starting host (GHES). Invalid values fail closed
  naming the variable. The connected account drives the Repository
  client and repo selector.
- Google (Drive/Calendar/Gmail read scopes) and Apple providers are
  wired and enabled by host configuration; both stay deferred. Apple
  additionally requires a paid developer account and a verified HTTPS
  domain on the host.
- Host access is a separate per-account flag: registration is open,
  every account starts without host access, and only flagged accounts
  touch the machine Dockflow runs on (terminal, files, git, database
  writes, coding agents, gated MCP tools). The machine owner manages
  the flag in Preferences → Host access; the flag is read fresh from
  Postgres on every gated call, so revocation takes effect
  immediately.

## Data and persistence

Accounts, sessions, two-factor secrets, passkey credentials, and
linked provider accounts live in Postgres through Better Auth tables;
per-account application data keys off the account identity. GitHub
tokens are AES-256-GCM encrypted at rest with per-user `gh`
configuration. On sign-in, the newer of the localStorage mirror and
the Postgres copy wins for synced state.

## Configuration

Providers are enabled by host configuration in `.env` (server secrets
only, never in chat or the client bundle): OAuth client credentials,
passkey RP ID/origin overrides, and the assistant-bridge owner email
that identifies the machine owner. Unconfigured providers stay hidden
rather than failing. Assistant display name and mailbox location are
per-install configuration, a general mechanism any self-hoster can
point at their own agent.

## Invariants and security

- Every surface is session-gated; host-touching surfaces additionally
  require the host-access flag, checked server-side on each call.
- Clients cannot set `hostAccess` at sign-up or profile update; only
  the owner grants it, and invites never grant owner.
- Sign-in errors never reveal account existence; forms never silently
  disable submit for invalid input.
- An invite mechanism is under rethink and is not approved product
  direction; new access paths wait for that decision, with host login
  as the gate.

## Verification

`bun run verify` covers auth through unit tests for the form
validators, smoke tests, and the headless e2e flow signing in with the
fixed test account (never a real user's credentials). Passkey enrol
and verify on the serving origin is an optional outstanding check;
live verification is sign-in working on the desktop client.

## Links

- Product: [PRD §2, §7](../../PRD.md); rules: [AGENTS.md](../../AGENTS.md);
  work list: [PLAN.md](../../PLAN.md)
- Decisions: [ADR-0004 Better Auth](../decisions/0004-better-auth.md),
  [ADR-0018 GitHub device flow](../decisions/0018-github-gh-device-flow.md),
  [ADR-0015 keychain crypto](../decisions/0015-keychain-client-crypto-virtual-authenticator.md)
- Plans: [login-2fa](../plans/login-2fa.md),
  [passkeys](../plans/passkeys.md),
  [host-access](../plans/host-access.md),
  [github-without-gh-cli](../plans/github-without-gh-cli.md),
  [remote-server-login](../plans/remote-server-login.md)
- Requirements: [github.md](github.md)
- Sibling contracts: [security.md](security.md),
  [data-server-api.md](data-server-api.md)
