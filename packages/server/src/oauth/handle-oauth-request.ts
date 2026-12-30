// biome-ignore-all lint/style/useNamingConvention: OAuth 2.1 wire format is snake_case (RFC 8414/6749)
import { createHash, createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { and, eq, isNull } from 'drizzle-orm';
import { getAuth } from '../auth';
import { mcpTokens } from '../db/mcp-token-schema';
import {
  oauthAuthorizationCodes,
  oauthClients,
  oauthGrants,
  oauthRefreshTokens,
} from '../db/oauth-grant-schema';
import { workspaceMembers, workspaces } from '../db/workspace-schema';
import { getServerConfig } from '../get-server-config';
import { createMcpTokenSecret } from '../mcp/create-mcp-token-secret';
import { hashMcpToken } from '../mcp/hash-mcp-token';
import { mcpTokenPrefix } from '../mcp/mcp-token-prefix';
import { normalizeMcpTokenScopes } from '../mcp/normalize-mcp-token-scopes';
import { requireDb } from '../require-db';
import { workspaceRoleAtLeast } from '../workspace-rls';
import { writeAuditAndOutbox } from '../write-audit-and-outbox';
import { parseOauthScopes } from './parse-oauth-scopes';
import { validateRedirectUri } from './validate-redirect-uri';
import { verifyPkce } from './verify-pkce';

/**
 * OAuth 2.1 authorization server for MCP/API access (database.md
 * §22), built on the existing Better Auth session: interactive
 * consent in the browser, authorization code + PKCE (S256 only),
 * short-lived scoped workspace-bound access tokens (ordinary
 * `mcp_tokens` rows, so MCP tool filtering/expiry/revocation share
 * one path), rotating refresh tokens with reuse detection, dynamic
 * client registration, and RFC 7009 revocation. Better Auth 1.7
 * ships no OAuth-provider plugin, so this is the provider; no new
 * dependency. Fail-closed everywhere: unknown client/scope, redirect
 * mismatch, missing PKCE, expired/consumed code, lost workspace
 * membership and refresh reuse all refuse (reuse also revokes the
 * grant).
 */

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;
const CODE_TTL_MS = 5 * 60 * 1000;
const REFRESH_PREFIX = 'dfrefresh_';
const CODE_PREFIX = 'dfcode_';

type Tx = Parameters<Parameters<ReturnType<typeof requireDb>['transaction']>[0]>[0];

function sha256(value: string): string {
  return createHash('sha256').update(value).digest('hex');
}

function oauthError(error: string, description: string, status = 400): Response {
  return Response.json(
    { error, error_description: description },
    { status, headers: { 'cache-control': 'no-store' } },
  );
}

function issuer(request: Request): string {
  const configured = getServerConfig().publicUrl;
  return configured || new URL(request.url).origin;
}

/** Authorization-server + protected-resource metadata (RFC 8414/9728). */
export function oauthMetadata(request: Request, kind: 'server' | 'resource'): Response {
  const base = issuer(request);
  const body =
    kind === 'server'
      ? {
          issuer: base,
          authorization_endpoint: `${base}/api/oauth/authorize`,
          token_endpoint: `${base}/api/oauth/token`,
          registration_endpoint: `${base}/api/oauth/register`,
          revocation_endpoint: `${base}/api/oauth/revoke`,
          response_types_supported: ['code'],
          grant_types_supported: ['authorization_code', 'refresh_token'],
          code_challenge_methods_supported: ['S256'],
          token_endpoint_auth_methods_supported: ['none'],
          scopes_supported: ['read', 'write', 'delete'],
        }
      : {
          resource: `${base}/api/mcp`,
          authorization_servers: [base],
          scopes_supported: ['read', 'write', 'delete'],
          bearer_methods_supported: ['header'],
        };
  return Response.json(body, { headers: { 'cache-control': 'no-store' } });
}

async function registerClient(request: Request): Promise<Response> {
  let body: Record<string, unknown>;
  try {
    body = (await request.json()) as Record<string, unknown>;
  } catch {
    return oauthError('invalid_client_metadata', 'registration body must be JSON');
  }
  const redirectUris = body.redirect_uris;
  if (!Array.isArray(redirectUris) || redirectUris.length === 0 || redirectUris.length > 10) {
    return oauthError('invalid_redirect_uri', 'redirect_uris must list 1-10 URIs');
  }
  let validated: string[];
  try {
    validated = redirectUris.map((uri) => {
      if (typeof uri !== 'string') throw new Error('redirect_uris entries must be strings');
      return validateRedirectUri(uri);
    });
  } catch (error) {
    return oauthError(
      'invalid_redirect_uri',
      error instanceof Error ? error.message : 'invalid redirect_uri',
    );
  }
  const name =
    typeof body.client_name === 'string' && body.client_name.trim()
      ? body.client_name.trim().slice(0, 120)
      : 'MCP client';
  const clientId = `dfclient_${randomBytes(18).toString('base64url')}`;
  await requireDb().insert(oauthClients).values({ id: clientId, name, redirectUris: validated });
  return Response.json(
    {
      client_id: clientId,
      client_name: name,
      redirect_uris: validated,
      grant_types: ['authorization_code', 'refresh_token'],
      response_types: ['code'],
      token_endpoint_auth_method: 'none',
    },
    { status: 201, headers: { 'cache-control': 'no-store' } },
  );
}

interface AuthorizeParams {
  clientId: string;
  redirectUri: string;
  scopes: string[];
  state: string | null;
  codeChallenge: string;
}

function parseAuthorizeParams(params: URLSearchParams): AuthorizeParams | Response {
  if (params.get('response_type') !== 'code') {
    return oauthError('unsupported_response_type', 'response_type must be code');
  }
  const clientId = params.get('client_id') ?? '';
  const redirectUri = params.get('redirect_uri') ?? '';
  const codeChallenge = params.get('code_challenge') ?? '';
  if (!clientId || !redirectUri) {
    return oauthError('invalid_request', 'client_id and redirect_uri are required');
  }
  if (
    params.get('code_challenge_method') !== 'S256' ||
    !/^[A-Za-z0-9_-]{43}$/.test(codeChallenge)
  ) {
    return oauthError('invalid_request', 'PKCE S256 code_challenge is required');
  }
  let scopes: string[];
  try {
    scopes = parseOauthScopes(params.get('scope'));
  } catch (error) {
    return oauthError('invalid_scope', error instanceof Error ? error.message : 'invalid scope');
  }
  return { clientId, redirectUri, scopes, state: params.get('state'), codeChallenge };
}

async function loadClient(clientId: string, redirectUri: string) {
  const [client] = await requireDb()
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);
  if (!client) return null;
  if (!client.redirectUris.includes(redirectUri)) return null;
  return client;
}

function escapeHtml(value: string): string {
  return value.replace(
    /[&<>"']/g,
    (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[ch] as string,
  );
}

/** Consent CSRF MAC keyed by the session token only the browser holds. */
function consentMac(sessionToken: string, payload: string): string {
  return createHmac('sha256', sessionToken).update(payload).digest('base64url');
}

async function authorizeGet(request: Request, params: URLSearchParams): Promise<Response> {
  const parsed = parseAuthorizeParams(params);
  if (parsed instanceof Response) return parsed;
  const client = await loadClient(parsed.clientId, parsed.redirectUri);
  if (!client) return oauthError('invalid_client', 'unknown client or redirect_uri mismatch');
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) {
    const returnTo = encodeURIComponent(`${new URL(request.url).pathname}?${params.toString()}`);
    return new Response(null, {
      status: 302,
      headers: { location: `/?returnTo=${returnTo}`, 'cache-control': 'no-store' },
    });
  }
  const memberships = await requireDb()
    .select({ id: workspaces.id, name: workspaces.name, kind: workspaces.kind })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(and(eq(workspaceMembers.userId, session.user.id), isNull(workspaces.deletedAt)));
  if (memberships.length === 0) {
    return oauthError('access_denied', 'account has no workspace to bind the grant to', 403);
  }
  const payload = JSON.stringify({ ...parsed, userId: session.user.id });
  const mac = consentMac(session.session.token, payload);
  const scopeBoxes = parsed.scopes
    .map(
      (scope) =>
        `<label><input type="checkbox" name="scope" value="${scope}" checked> ${scope}</label>`,
    )
    .join('');
  const workspaceOptions = memberships
    .map(
      (ws) =>
        `<option value="${ws.id}"${ws.kind === 'personal' ? ' selected' : ''}>${escapeHtml(ws.name)}</option>`,
    )
    .join('');
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><title>Authorize ${escapeHtml(client.name)} — Dockflow</title></head>
<body><main><h1>Authorize ${escapeHtml(client.name)}</h1>
<p>${escapeHtml(client.name)} requests MCP/API access to your Dockflow account (${escapeHtml(session.user.email)}), bound to one workspace. Access tokens last ${ACCESS_TOKEN_TTL_SECONDS / 60} minutes; you can revoke the grant at any time.</p>
<form method="post" action="/api/oauth/authorize">
<input type="hidden" name="payload" value="${escapeHtml(payload)}">
<input type="hidden" name="mac" value="${mac}">
<fieldset><legend>Scopes</legend>${scopeBoxes}</fieldset>
<label>Workspace <select name="workspace_id">${workspaceOptions}</select></label>
<button type="submit" name="decision" value="approve">Approve</button>
<button type="submit" name="decision" value="deny">Deny</button>
</form></main></body></html>`;
  return new Response(html, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store' },
  });
}

function redirectWith(redirectUri: string, values: Record<string, string | null>): Response {
  const url = new URL(redirectUri);
  for (const [key, value] of Object.entries(values)) {
    if (value !== null) url.searchParams.set(key, value);
  }
  return new Response(null, {
    status: 302,
    headers: { location: url.toString(), 'cache-control': 'no-store' },
  });
}

async function authorizePost(request: Request): Promise<Response> {
  const session = await getAuth().api.getSession({ headers: request.headers });
  if (!session) return oauthError('access_denied', 'sign in required', 401);
  const form = await request.formData();
  const payload = String(form.get('payload') ?? '');
  const mac = String(form.get('mac') ?? '');
  const expected = consentMac(session.session.token, payload);
  const macOk =
    mac.length === expected.length && timingSafeEqual(Buffer.from(mac), Buffer.from(expected));
  if (!macOk) return oauthError('invalid_request', 'consent form failed verification');
  let parsed: AuthorizeParams & { userId: string };
  try {
    parsed = JSON.parse(payload) as AuthorizeParams & { userId: string };
  } catch {
    return oauthError('invalid_request', 'consent payload unreadable');
  }
  if (parsed.userId !== session.user.id) {
    return oauthError('access_denied', 'consent was issued to another account', 403);
  }
  const client = await loadClient(parsed.clientId, parsed.redirectUri);
  if (!client) return oauthError('invalid_client', 'unknown client or redirect_uri mismatch');
  if (form.get('decision') !== 'approve') {
    return redirectWith(parsed.redirectUri, { error: 'access_denied', state: parsed.state });
  }
  const chosen = form.getAll('scope').map(String);
  let scopes: string[];
  try {
    scopes = normalizeMcpTokenScopes(chosen);
  } catch {
    return oauthError('invalid_scope', 'choose at least one of the requested scopes');
  }
  if (!scopes.every((scope) => parsed.scopes.includes(scope))) {
    return oauthError('invalid_scope', 'consent cannot widen requested scopes');
  }
  const workspaceId = String(form.get('workspace_id') ?? '');
  const [membership] = await requireDb()
    .select({ workspaceId: workspaceMembers.workspaceId })
    .from(workspaceMembers)
    .where(
      and(
        eq(workspaceMembers.userId, session.user.id),
        eq(workspaceMembers.workspaceId, workspaceId),
      ),
    )
    .limit(1);
  if (!membership) {
    return oauthError('access_denied', 'not a member of the chosen workspace', 403);
  }
  const code = `${CODE_PREFIX}${randomBytes(32).toString('base64url')}`;
  await requireDb()
    .insert(oauthAuthorizationCodes)
    .values({
      codeHash: sha256(code),
      userId: session.user.id,
      clientId: parsed.clientId,
      workspaceId,
      scopes,
      redirectUri: parsed.redirectUri,
      codeChallenge: parsed.codeChallenge,
      expiresAt: new Date(Date.now() + CODE_TTL_MS),
    });
  return redirectWith(parsed.redirectUri, { code, state: parsed.state });
}

/** Mint the access+refresh pair for a grant, inside the caller's tx. */
async function issueTokens(
  tx: Tx,
  grant: {
    id: string;
    userId: string;
    workspaceId: string;
    workspaceRole: string;
    scopes: string[];
    clientName: string;
  },
) {
  const accessSecret = createMcpTokenSecret();
  await tx.insert(mcpTokens).values({
    id: randomUUID(),
    userId: grant.userId,
    name: `OAuth: ${grant.clientName}`.slice(0, 80),
    tokenHash: hashMcpToken(accessSecret),
    prefix: mcpTokenPrefix(accessSecret),
    scopes: grant.scopes,
    workspaceId: grant.workspaceId,
    workspaceRole: grant.workspaceRole,
    oauthGrantId: grant.id,
    expiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000),
  });
  const refreshSecret = `${REFRESH_PREFIX}${randomBytes(32).toString('base64url')}`;
  await tx.insert(oauthRefreshTokens).values({
    grantId: grant.id,
    workspaceId: grant.workspaceId,
    tokenHash: sha256(refreshSecret),
    expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_MS),
  });
  return { accessSecret, refreshSecret };
}

function tokenResponse(
  issued: { accessSecret: string; refreshSecret: string },
  scopes: string[],
): Response {
  return Response.json(
    {
      access_token: issued.accessSecret,
      token_type: 'Bearer',
      expires_in: ACCESS_TOKEN_TTL_SECONDS,
      refresh_token: issued.refreshSecret,
      scope: scopes.join(' '),
    },
    { headers: { 'cache-control': 'no-store' } },
  );
}

/**
 * Live membership role, or null when membership ended (or the
 * workspace is deleted): grants snapshot it at creation and die
 * when the live role drops below the snapshot (database.md §22).
 */
async function memberRole(userId: string, workspaceId: string): Promise<string | null> {
  const [membership] = await requireDb()
    .select({ role: workspaceMembers.role })
    .from(workspaceMembers)
    .innerJoin(workspaces, eq(workspaces.id, workspaceMembers.workspaceId))
    .where(
      and(
        eq(workspaceMembers.userId, userId),
        eq(workspaceMembers.workspaceId, workspaceId),
        isNull(workspaces.deletedAt),
      ),
    )
    .limit(1);
  return membership?.role ?? null;
}

/** Revoke a grant and every access token it issued. */
export async function revokeGrant(tx: Tx, grantId: string): Promise<void> {
  const now = new Date();
  await tx
    .update(oauthGrants)
    .set({ revokedAt: now })
    .where(and(eq(oauthGrants.id, grantId), isNull(oauthGrants.revokedAt)));
  await tx
    .update(mcpTokens)
    .set({ revokedAt: now })
    .where(and(eq(mcpTokens.oauthGrantId, grantId), isNull(mcpTokens.revokedAt)));
  await tx
    .update(oauthRefreshTokens)
    .set({ revokedAt: now })
    .where(and(eq(oauthRefreshTokens.grantId, grantId), isNull(oauthRefreshTokens.revokedAt)));
}

async function exchangeCode(form: URLSearchParams): Promise<Response> {
  const code = form.get('code') ?? '';
  const clientId = form.get('client_id') ?? '';
  const redirectUri = form.get('redirect_uri') ?? '';
  const verifier = form.get('code_verifier') ?? '';
  if (!code.startsWith(CODE_PREFIX) || !clientId || !verifier) {
    return oauthError('invalid_request', 'code, client_id and code_verifier are required');
  }
  const db = requireDb();
  const [row] = await db
    .select()
    .from(oauthAuthorizationCodes)
    .where(eq(oauthAuthorizationCodes.codeHash, sha256(code)))
    .limit(1);
  if (!row || row.consumedAt || row.expiresAt.getTime() <= Date.now()) {
    return oauthError('invalid_grant', 'authorization code is expired or already used');
  }
  if (row.clientId !== clientId || row.redirectUri !== redirectUri) {
    return oauthError('invalid_grant', 'code was issued to another client or redirect_uri');
  }
  if (!verifyPkce(verifier, row.codeChallenge)) {
    return oauthError('invalid_grant', 'PKCE verification failed');
  }
  const [client] = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);
  if (!client) return oauthError('invalid_client', 'unknown client');
  const workspaceRole = await memberRole(row.userId, row.workspaceId);
  if (!workspaceRole) {
    return oauthError('invalid_grant', 'workspace membership ended');
  }
  const issued = await db.transaction(async (tx) => {
    const consumed = await tx
      .update(oauthAuthorizationCodes)
      .set({ consumedAt: new Date() })
      .where(
        and(eq(oauthAuthorizationCodes.id, row.id), isNull(oauthAuthorizationCodes.consumedAt)),
      )
      .returning({ id: oauthAuthorizationCodes.id });
    if (consumed.length === 0) return null;
    const [grant] = await tx
      .insert(oauthGrants)
      .values({
        userId: row.userId,
        clientId: row.clientId,
        workspaceId: row.workspaceId,
        scopes: row.scopes,
        workspaceRole,
        lastUsedAt: new Date(),
      })
      .returning({ id: oauthGrants.id });
    if (!grant) throw new Error('grant insert returned no row');
    const pair = await issueTokens(tx, {
      id: grant.id,
      userId: row.userId,
      workspaceId: row.workspaceId,
      workspaceRole,
      scopes: row.scopes,
      clientName: client.name,
    });
    await writeAuditAndOutbox(tx, {
      userId: row.userId,
      workspaceId: row.workspaceId,
      actorType: 'user',
      actorId: row.userId,
      action: 'oauth.grant.created',
      entityType: 'oauth_grant',
      entityId: grant.id,
      metadata: { clientId: row.clientId, scopes: row.scopes },
      topic: 'oauth.grant.changed',
      payload: { grantId: grant.id, change: 'created' },
    });
    return pair;
  });
  if (!issued) return oauthError('invalid_grant', 'authorization code already used');
  return tokenResponse(issued, row.scopes);
}

async function exchangeRefresh(form: URLSearchParams): Promise<Response> {
  const secret = form.get('refresh_token') ?? '';
  const clientId = form.get('client_id') ?? '';
  if (!secret.startsWith(REFRESH_PREFIX) || !clientId) {
    return oauthError('invalid_request', 'refresh_token and client_id are required');
  }
  const db = requireDb();
  const [row] = await db
    .select()
    .from(oauthRefreshTokens)
    .where(eq(oauthRefreshTokens.tokenHash, sha256(secret)))
    .limit(1);
  if (!row) return oauthError('invalid_grant', 'unknown refresh token');
  const [grant] = await db
    .select()
    .from(oauthGrants)
    .where(eq(oauthGrants.id, row.grantId))
    .limit(1);
  if (!grant || grant.clientId !== clientId) {
    return oauthError('invalid_grant', 'refresh token was issued to another client');
  }
  if (row.usedAt || row.revokedAt) {
    await db.transaction((tx) => revokeGrant(tx, grant.id));
    return oauthError('invalid_grant', 'refresh token reuse detected; grant revoked');
  }
  if (grant.revokedAt || row.expiresAt.getTime() <= Date.now()) {
    return oauthError('invalid_grant', 'grant revoked or refresh token expired');
  }
  const liveRole = await memberRole(grant.userId, grant.workspaceId);
  if (
    !liveRole ||
    !workspaceRoleAtLeast(
      liveRole as 'owner' | 'admin' | 'member',
      grant.workspaceRole as 'owner' | 'admin' | 'member',
    )
  ) {
    await db.transaction((tx) => revokeGrant(tx, grant.id));
    return oauthError('invalid_grant', 'workspace membership ended; grant revoked');
  }
  const [client] = await db
    .select()
    .from(oauthClients)
    .where(eq(oauthClients.id, clientId))
    .limit(1);
  if (!client) return oauthError('invalid_client', 'unknown client');
  const issued = await db.transaction(async (tx) => {
    const rotated = await tx
      .update(oauthRefreshTokens)
      .set({ usedAt: new Date() })
      .where(and(eq(oauthRefreshTokens.id, row.id), isNull(oauthRefreshTokens.usedAt)))
      .returning({ id: oauthRefreshTokens.id });
    if (rotated.length === 0) return null;
    await tx
      .update(oauthGrants)
      .set({ lastUsedAt: new Date() })
      .where(eq(oauthGrants.id, grant.id));
    return issueTokens(tx, {
      id: grant.id,
      userId: grant.userId,
      workspaceId: grant.workspaceId,
      workspaceRole: grant.workspaceRole,
      scopes: grant.scopes,
      clientName: client.name,
    });
  });
  if (!issued) {
    await db.transaction((tx) => revokeGrant(tx, grant.id));
    return oauthError('invalid_grant', 'refresh token reuse detected; grant revoked');
  }
  return tokenResponse(issued, grant.scopes);
}

async function revoke(request: Request): Promise<Response> {
  const form = new URLSearchParams(await request.text());
  const token = form.get('token') ?? '';
  const db = requireDb();
  if (token.startsWith(REFRESH_PREFIX)) {
    const [row] = await db
      .select({ grantId: oauthRefreshTokens.grantId })
      .from(oauthRefreshTokens)
      .where(eq(oauthRefreshTokens.tokenHash, sha256(token)))
      .limit(1);
    if (row) await db.transaction((tx) => revokeGrant(tx, row.grantId));
  } else if (token) {
    const [row] = await db
      .select({ id: mcpTokens.id, oauthGrantId: mcpTokens.oauthGrantId })
      .from(mcpTokens)
      .where(eq(mcpTokens.tokenHash, hashMcpToken(token)))
      .limit(1);
    if (row?.oauthGrantId) {
      await db.transaction((tx) => revokeGrant(tx, row.oauthGrantId as string));
    } else if (row) {
      await db
        .update(mcpTokens)
        .set({ revokedAt: new Date() })
        .where(and(eq(mcpTokens.id, row.id), isNull(mcpTokens.revokedAt)));
    }
  }
  return new Response(null, { status: 200, headers: { 'cache-control': 'no-store' } });
}

/** Route /api/oauth/* — returns null for paths this module does not own. */
export async function handleOauthRequest(request: Request): Promise<Response | null> {
  const url = new URL(request.url);
  if (url.pathname === '/api/oauth/register' && request.method === 'POST') {
    return registerClient(request);
  }
  if (url.pathname === '/api/oauth/authorize' && request.method === 'GET') {
    return authorizeGet(request, url.searchParams);
  }
  if (url.pathname === '/api/oauth/authorize' && request.method === 'POST') {
    return authorizePost(request);
  }
  if (url.pathname === '/api/oauth/token' && request.method === 'POST') {
    const form = new URLSearchParams(await request.text());
    const grantType = form.get('grant_type');
    if (grantType === 'authorization_code') return exchangeCode(form);
    if (grantType === 'refresh_token') return exchangeRefresh(form);
    return oauthError('unsupported_grant_type', `grant_type ${grantType ?? ''} is not supported`);
  }
  if (url.pathname === '/api/oauth/revoke' && request.method === 'POST') {
    return revoke(request);
  }
  if (url.pathname.startsWith('/api/oauth/')) {
    return oauthError('invalid_request', 'unknown OAuth endpoint', 404);
  }
  return null;
}
