# TODO

## Social login credentials (code done, credentials pending)

GitHub connects today via the `gh` CLI device flow (account menu →
Connect GitHub, ADR-0018) — no OAuth app needed. Google and Apple
sign-in are implemented in Better Auth (`src/server/auth.ts`) with
service-use scopes and account linking; providers enable automatically
when their env vars are set.

- [ ] Create a Google OAuth client (Cloud Console → APIs & Services → Credentials)
      - JavaScript origin: `http://127.0.0.1:5173`
      - Redirect URI: `http://127.0.0.1:5173/api/auth/callback/google`
      - Consent screen in Testing mode, self as test user
      - Put `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env`
- [ ] Restart the API (`ops/ensure-stack.sh`) and test Google sign-in,
      account linking, and the Drive / Calendar data pulls
- [ ] Apple: needs a paid Apple Developer account and a verified HTTPS
      domain (Apple rejects `127.0.0.1` return URLs). When Dockflow has a
      domain, create a Services ID + key and set `APPLE_CLIENT_ID`,
      `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` in `.env`.

## Styling engine (`docs/STYLING-ENGINE.md`, 217 done / 38 open)

- [x] §N rail overflow menu mode (`general.railOverflow` = menu) —
      built on `agent/styling-rail-overflow-menu`, merge pending
- [ ] Remaining §A–§Y boxes: see checklist (several built on
      unmerged `agent/styling-*` branches awaiting merge)
