# TODO

## Social login credentials (code done, credentials pending)

GitHub, Google and Apple sign-in are implemented in Better Auth
(`src/server/auth.ts`) with service-use scopes, account linking, and
Data-panel integrations. Providers enable automatically when their env
vars are set; until then `authProviders` reports them as unconfigured and
the buttons stay hidden.

- [ ] Create a GitHub OAuth app (Settings → Developer settings → OAuth Apps)
      - Homepage URL: `http://127.0.0.1:5173`
      - Callback URL: `http://127.0.0.1:5173/api/auth/callback/github`
      - Put `GITHUB_CLIENT_ID` / `GITHUB_CLIENT_SECRET` in `.env`
- [ ] Create a Google OAuth client (Cloud Console → APIs & Services → Credentials)
      - JavaScript origin: `http://127.0.0.1:5173`
      - Redirect URI: `http://127.0.0.1:5173/api/auth/callback/google`
      - Consent screen in Testing mode, self as test user
      - Put `GOOGLE_CLIENT_ID` / `GOOGLE_CLIENT_SECRET` in `.env`
- [ ] Restart the API (`bun run server`) and test sign-in, account linking,
      and the GitHub repos / Drive / Calendar pulls in the Data panel
- [ ] Apple: needs a paid Apple Developer account and a verified HTTPS
      domain (Apple rejects `127.0.0.1` return URLs). When Dockflow has a
      domain, create a Services ID + key and set `APPLE_CLIENT_ID`,
      `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_PRIVATE_KEY` in `.env`.
