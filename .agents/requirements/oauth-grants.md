---
title: OAuth grants for MCP/API access
status: implemented
updated: 2026-12-30
# req:oauth-grants-0001
---

Preserved contract detail (former plan: oauth-grants.md; disposition: preserved): this file carries the former plan contract verbatim, so deleting the plans directory loses no contract content. <!-- req:oauth-grants-0002 -->

# OAuth grants for MCP/API access <!-- req:oauth-grants-0003 -->

Contract (database.md §22): Dockflow is an OAuth 2.1 authorization <!-- req:oauth-grants-0004 -->
server for MCP/API clients, built on the Better Auth session (Better
Auth 1.7 ships no OAuth-provider plugin; no new dependency).

- Discovery: `GET /.well-known/oauth-authorization-server`, <!-- req:oauth-grants-0005 -->
  `GET /.well-known/oauth-protected-resource`; MCP 401 carries
  `WWW-Authenticate: Bearer resource_metadata=…`.
- Registration: `POST /api/oauth/register` (RFC 7591 subset, public <!-- req:oauth-grants-0006 -->
  clients, PKCE-only). Redirect URIs: https, or http on loopback;
  exact-match at authorize; no fragment/credentials.
- Authorize: `GET /api/oauth/authorize` requires the interactive <!-- req:oauth-grants-0007 -->
  Better Auth session (sign-in redirect with returnTo), renders
  consent (client, scopes as narrowing checkboxes, workspace picker
  from memberships). `POST` verifies a consent MAC keyed by the
  session token, membership, and scope non-widening; issues a hashed
  single-use code (5 min) bound to client/redirect/workspace/scopes/
  PKCE S256 challenge. Deny redirects `error=access_denied`.
- Token: `POST /api/oauth/token` authorization_code (PKCE verifier, <!-- req:oauth-grants-0008 -->
  client+redirect match, membership re-check) and refresh_token.
  Access token = `mcp_tokens` row, 15 min, scopes + workspace_id +
  oauth_grant_id, so MCP tool filtering, expiry, revocation and
  audit share the token path. Refresh tokens hashed, 30 d, rotate on
  every use; reuse of a rotated/revoked refresh revokes the whole
  grant. Membership loss at refresh/exchange revokes/refuses.
- Revoke: `POST /api/oauth/revoke` (RFC 7009) and interactive-only <!-- req:oauth-grants-0009 -->
  tRPC `mcp.listGrants`/`mcp.revokeGrant`.
- Enforcement: token session carries scopes (existing <!-- req:oauth-grants-0010 -->
  `mcpScopeDenial` + registry filtering) and workspace binding;
  workspace-bound tokens die with membership at authentication and
  are denied tool calls naming another workspace.
- Tables: `oauth_clients`, `oauth_grants`, <!-- req:oauth-grants-0011 -->
  `oauth_authorization_codes`, `oauth_refresh_tokens`;
  `mcp_tokens.oauth_grant_id`. Migration `0053_oauth_grants`
  (tenant RLS on grants/codes; clients/refresh RLS-enabled).
  Grants snapshot `workspace_role` at creation; access tokens
  carry it as mint-time `workspace_role` and refresh refuses
  when the live role drops below the snapshot (membership
  death). CORS: register/token/revoke + discovery are public
  non-credentialed paths; authorize keeps the exact-origin
  credentialed gate.
