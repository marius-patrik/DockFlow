/**
 * OAuth grants through the real API surfaces (database.md §22):
 * dynamic registration, interactive consent with a real Better Auth
 * session, code+PKCE exchange, scoped workspace-bound access token
 * on the MCP path (read tool runs, write tool scope-denied),
 * refresh rotation, and reuse detection revoking the grant.
 *
 * Run: DATABASE_URL=<redacted> \
 *   bun .dev/scripts/oauth-grants-smoke.ts
 */
import { eq } from 'drizzle-orm';
import { getAuth } from '../../packages/server/src/auth';
import { user } from '../../packages/server/src/db/auth-schema';
import { getDb } from '../../packages/server/src/db/index';
import { workspaceMembers, workspaces } from '../../packages/server/src/db/workspace-schema';
import { callDockflowTool } from '../../packages/server/src/mcp/call-tool';
import { ownerSessionForBearer } from '../../packages/server/src/mcp/owner-session-for-bearer';
import { handleOauthRequest } from '../../packages/server/src/oauth/handle-oauth-request';
import { pkceChallenge } from '../../packages/server/src/oauth/verify-pkce';

let failures = 0;
function check(name: string, condition: boolean, detail = '') {
  console.log(`${condition ? 'ok' : 'FAIL'}  ${name}${detail ? ` — ${detail}` : ''}`);
  if (!condition) failures += 1;
}

// The smoke creates its own account; on a shared smoke database the
// bootstrap guard has already closed sign-up behind earlier smokes'
// accounts, so this process opts into open sign-up explicitly.
// Config resolves lazily on first getAuth(), after this assignment.
process.env.DOCKFLOW_SIGNUP = 'open';

if (!process.env.DATABASE_URL) {
  console.error('FAIL  DATABASE_URL is required for the OAuth grants suite');
  process.exit(1);
}
const db = getDb();
if (!db) {
  console.error('FAIL  getDb() returned null with DATABASE_URL set');
  process.exit(1);
}

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const email = `oauth-${suffix}@test.invalid`;
const base = 'http://127.0.0.1:3000';
const redirectUri = 'http://127.0.0.1:8765/callback';
const verifier = 'dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk';
const password = `Smoke-${crypto.randomUUID()}`;

let userId = '';
try {
  const signUp = await getAuth().api.signUpEmail({
    body: { name: 'OAuth Smoke', email, password },
    asResponse: true,
  });
  check(
    'sign-up creates the account',
    signUp.ok,
    signUp.ok ? `status ${signUp.status}` : `status ${signUp.status}: ${await signUp.text()}`,
  );
  if (!signUp.ok) throw new Error(`sign-up failed with status ${signUp.status}`);
  const cookie = (signUp.headers.get('set-cookie') ?? '').split(';')[0] ?? '';
  const [row] = await db.select().from(user).where(eq(user.email, email)).limit(1);
  userId = row?.id ?? '';
  check('session cookie issued', cookie.length > 0 && userId.length > 0);

  const [workspace] = await db
    .insert(workspaces)
    .values({ ownerId: userId, name: 'OAuth Smoke', slug: `oauth-${suffix}`, kind: 'personal' })
    .returning({ id: workspaces.id });
  if (!workspace) throw new Error('workspace insert returned no row');
  await db.insert(workspaceMembers).values({ workspaceId: workspace.id, userId, role: 'owner' });

  const registered = await handleOauthRequest(
    new Request(`${base}/api/oauth/register`, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ client_name: 'Smoke MCP', redirect_uris: [redirectUri] }),
    }),
  );
  const client = (await registered?.json()) as { client_id: string };
  check(
    'dynamic registration issues a client id',
    registered?.status === 201 && !!client.client_id,
  );

  const authorizeUrl = new URL(`${base}/api/oauth/authorize`);
  authorizeUrl.search = new URLSearchParams({
    response_type: 'code',
    client_id: client.client_id,
    redirect_uri: redirectUri,
    scope: 'read write',
    state: 'smoke-state',
    code_challenge: pkceChallenge(verifier),
    code_challenge_method: 'S256',
  }).toString();
  const consent = await handleOauthRequest(new Request(authorizeUrl, { headers: { cookie } }));
  const html = (await consent?.text()) ?? '';
  check(
    'consent screen renders for the signed-in user',
    consent?.status === 200 && html.includes('Smoke MCP'),
  );
  const payload = /name="payload" value="([^"]+)"/.exec(html)?.[1]?.replaceAll('&quot;', '"') ?? '';
  const mac = /name="mac" value="([^"]+)"/.exec(html)?.[1] ?? '';

  const form = new URLSearchParams();
  form.set('payload', payload);
  form.set('mac', mac);
  form.set('decision', 'approve');
  form.append('scope', 'read');
  form.set('workspace_id', workspace.id);
  const approved = await handleOauthRequest(
    new Request(`${base}/api/oauth/authorize`, {
      method: 'POST',
      headers: { cookie, 'content-type': 'application/x-www-form-urlencoded' },
      body: form.toString(),
    }),
  );
  const location = new URL(approved?.headers.get('location') ?? 'http://invalid/');
  const code = location.searchParams.get('code') ?? '';
  check(
    'consent approval redirects with code + state',
    approved?.status === 302 &&
      code.startsWith('dfcode_') &&
      location.searchParams.get('state') === 'smoke-state',
  );

  const exchange = (body: Record<string, string>) =>
    handleOauthRequest(
      new Request(`${base}/api/oauth/token`, {
        method: 'POST',
        headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams(body).toString(),
      }),
    );
  const tokenResponse = await exchange({
    grant_type: 'authorization_code',
    code,
    client_id: client.client_id,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });
  const tokens = (await tokenResponse?.json()) as {
    access_token: string;
    refresh_token: string;
    expires_in: number;
    scope: string;
  };
  check(
    'code exchange issues short-lived read-scoped tokens',
    tokenResponse?.status === 200 &&
      tokens.access_token.startsWith('dfmcp_') &&
      tokens.refresh_token.startsWith('dfrefresh_') &&
      tokens.expires_in === 900 &&
      tokens.scope === 'read',
  );

  const replay = await exchange({
    grant_type: 'authorization_code',
    code,
    client_id: client.client_id,
    redirect_uri: redirectUri,
    code_verifier: verifier,
  });
  check('authorization code is single-use', replay?.status === 400);

  const session = await ownerSessionForBearer(
    new Request(`${base}/api/mcp`, {
      headers: { authorization: `Bearer ${tokens.access_token}` },
    }),
  );
  check('access token authenticates as the granting user', session?.user.id === userId);
  const ctx = { session, headers: new Headers() } as Parameters<typeof callDockflowTool>[0];
  const read = await callDockflowTool(ctx, 'dockflow_workspaces_members', {
    workspaceId: workspace.id,
  });
  check('read tool runs under the grant', read.ok, JSON.stringify(read).slice(0, 300));
  const write = await callDockflowTool(ctx, 'dockflow_ui_open_panel', { panelId: 'files' });
  check(
    'write tool is scope-denied (consent narrowed to read)',
    !write.ok && 'error' in write && write.error.includes("scope 'write' required"),
    !write.ok && 'error' in write ? write.error : '',
  );

  const refreshed = await exchange({
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
    client_id: client.client_id,
  });
  const rotated = (await refreshed?.json()) as { access_token: string; refresh_token: string };
  check(
    'refresh rotates to a fresh pair',
    refreshed?.status === 200 &&
      rotated.access_token !== tokens.access_token &&
      rotated.refresh_token !== tokens.refresh_token,
  );

  const reuse = await exchange({
    grant_type: 'refresh_token',
    refresh_token: tokens.refresh_token,
    client_id: client.client_id,
  });
  check('rotated refresh reuse is refused', reuse?.status === 400);
  const afterReuse = await ownerSessionForBearer(
    new Request(`${base}/api/mcp`, {
      headers: { authorization: `Bearer ${rotated.access_token}` },
    }),
  );
  check('reuse revokes the whole grant (access token dead)', afterReuse === null);
} finally {
  // Best-effort cleanup: the append-only audit ledger retains its
  // rows (and blocks the workspace FK nulling), so the smoke user
  // may remain in the throwaway database by design.
  if (userId)
    await db
      .delete(user)
      .where(eq(user.id, userId))
      .catch(() => undefined);
}

if (failures > 0) {
  console.error(`${failures} OAuth grant check(s) failed`);
  process.exit(1);
}
console.log('oauth grants smoke: all checks passed');
