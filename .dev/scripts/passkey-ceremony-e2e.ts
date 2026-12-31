/**
 * Passkey ceremony through the real API (PLAN row 63, issue #255):
 * enrol + sign-in with a Chrome virtual authenticator (CDP
 * `WebAuthn.addVirtualAuthenticator`, playwright-core + chrome from
 * ~/workspace/tools/pwtest — deliberately no repo dependency).
 *
 * The script spawns its own API server on a free localhost port with
 * PUBLIC_URL=http://localhost:<port> and no PASSKEY_RP_ID/PASSKEY_ORIGIN,
 * so the run also proves RP ID/origin derivation for a localhost
 * deployment (`resolve-passkey-config.ts`): the registration options
 * must carry rp.id "localhost" and `authProviders` must list the smoke
 * origin. A unique throwaway account enrols a resident passkey, signs
 * out, signs back in with the passkey alone, and is deleted again.
 *
 * Needs DATABASE_URL (the spawned server's database; schema pushed)
 * plus the headless browser tooling. Run: `bun run test:passkey`.
 * Wired into verify's headless section, where CI provides all three.
 */
import { existsSync } from 'node:fs';
import net from 'node:net';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { Client } from 'pg';
import { pwtestDir } from './pwtest-dir';
import { resolveChromeBin } from './resolve-chrome-bin';

let failures = 0;
function check(name: string, ok: boolean, detail = '') {
  console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}${detail ? ` — ${detail}` : ''}`);
  if (!ok) failures++;
}

const pwtest = pwtestDir();
const chrome = resolveChromeBin();
const playwrightEntry = path.join(pwtest, 'node_modules/playwright-core/index.mjs');
if (!chrome || !existsSync(playwrightEntry)) {
  console.error(`passkey-ceremony-e2e: playwright-core/chrome not found under ${pwtest}`);
  process.exit(2);
}
if (!process.env.DATABASE_URL) {
  console.error('passkey-ceremony-e2e: DATABASE_URL is required (spawned API server database)');
  process.exit(2);
}

// Free localhost port for the spawned API server.
const port = await new Promise<number>((resolve, reject) => {
  const probe = net.createServer();
  probe.once('error', reject);
  probe.listen(0, '127.0.0.1', () => {
    const address = probe.address();
    const chosen = typeof address === 'object' && address ? address.port : 0;
    probe.close(() => resolve(chosen));
  });
});
const origin = `http://localhost:${port}`;

const childEnv: Record<string, string> = {};
for (const [key, value] of Object.entries(process.env)) {
  if (value !== undefined) childEnv[key] = value;
}
// Derivation is under test: explicit passkey env must not leak in.
delete childEnv.PASSKEY_RP_ID;
delete childEnv.PASSKEY_ORIGIN;
Object.assign(childEnv, {
  HOST: '127.0.0.1',
  PORT: String(port),
  API_PORT: String(port),
  PUBLIC_URL: origin,
  TRUSTED_ORIGINS: origin,
  DOCKFLOW_SIGNUP: 'open',
  // Throwaway signing secret for this run only, never a real one.
  BETTER_AUTH_SECRET: `${crypto.randomUUID()}${crypto.randomUUID()}`,
});

const server = Bun.spawn(['bun', 'run', 'packages/server/src/index.ts'], {
  cwd: path.resolve(import.meta.dirname, '../..'),
  env: childEnv,
  stdout: 'pipe',
  stderr: 'pipe',
});
let serverLog = '';
async function drain(stream: ReadableStream<Uint8Array>) {
  const decoder = new TextDecoder();
  for await (const chunk of stream) {
    serverLog = (serverLog + decoder.decode(chunk)).slice(-4000);
  }
}
void drain(server.stdout);
void drain(server.stderr);

async function waitForHealth(): Promise<boolean> {
  const deadline = Date.now() + 90_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/api/health`, {
        signal: AbortSignal.timeout(3000),
      });
      const body = (await response.json().catch(() => null)) as { ok?: boolean } | null;
      if (response.ok && body?.ok) return true;
    } catch {
      // Server still starting; keep waiting until the deadline.
    }
    await Bun.sleep(500);
  }
  return false;
}

// playwright-core is an external test tool, not a repo dependency; the
// page/browser handles are used structurally.
// biome-ignore lint/suspicious/noExplicitAny: external tool, no repo types
const { chromium } = (await import(pathToFileURL(playwrightEntry).href)) as any;

const suffix = `${process.pid}-${Date.now().toString(36)}`;
const email = `passkey-smoke-${suffix}@example.com`;
const password = `Smoke-${crypto.randomUUID()}`;

try {
  check('spawned API server healthy', await waitForHealth(), origin);
  if (failures > 0) throw new Error(`server did not become healthy\n${serverLog}`);

  const browser = await chromium.launch({ executablePath: chrome, args: ['--no-sandbox'] });
  try {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(60_000);
    // Virtual platform authenticator: resident key + user verification,
    // presence simulated — the discoverable-credential sign-in path a
    // desktop passkey (Windows Hello / iCloud Keychain) takes.
    const cdp = await context.newCDPSession(page);
    await cdp.send('WebAuthn.enable', { enableUI: false });
    await cdp.send('WebAuthn.addVirtualAuthenticator', {
      options: {
        protocol: 'ctap2',
        transport: 'internal',
        hasResidentKey: true,
        hasUserVerification: true,
        isUserVerified: true,
        automaticPresenceSimulation: true,
      },
    });
    await page.goto(origin, { waitUntil: 'domcontentloaded', timeout: 60_000 });

    const result = await page.evaluate(
      async ({
        email: accountEmail,
        password: accountPassword,
      }: {
        email: string;
        password: string;
      }) => {
        const steps: Array<{ name: string; ok: boolean; detail: string }> = [];
        const record = (name: string, ok: boolean, detail = '') =>
          steps.push({ name, ok, detail: detail.slice(0, 300) });
        const b64urlToBuffer = (value: string) => {
          const base64 = value.replace(/-/g, '+').replace(/_/g, '/');
          const padded = base64 + '='.repeat((4 - (base64.length % 4)) % 4);
          const binary = atob(padded);
          const bytes = new Uint8Array(binary.length);
          for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
          return bytes.buffer;
        };
        const bufferToB64url = (buffer: ArrayBuffer) => {
          const bytes = new Uint8Array(buffer);
          let binary = '';
          for (const byte of bytes) binary += String.fromCharCode(byte);
          return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
        };
        const api = async (pathName: string, init?: RequestInit) => {
          const response = await fetch(pathName, {
            credentials: 'include',
            headers: { 'content-type': 'application/json' },
            ...init,
          });
          const text = await response.text();
          let body: unknown = null;
          try {
            body = JSON.parse(text);
          } catch {
            body = text;
          }
          return { status: response.status, ok: response.ok, body };
        };
        const post = (pathName: string, payload: unknown) =>
          api(pathName, { method: 'POST', body: JSON.stringify(payload) });

        // Server reports passkeys on, with this origin ceremony-accepted.
        const providers = await api('/api/trpc/authProviders');
        const providersData = (
          providers.body as { result?: { data?: { passkey?: boolean; passkeyOrigins?: string[] } } }
        )?.result?.data;
        record(
          'authProviders derives passkey config for the localhost origin',
          providersData?.passkey === true &&
            (providersData.passkeyOrigins ?? []).includes(window.location.origin),
          JSON.stringify(providersData ?? providers.body),
        );

        const signUp = await post('/api/auth/sign-up/email', {
          name: 'Passkey Smoke',
          email: accountEmail,
          password: accountPassword,
        });
        record('throwaway account created', signUp.ok, `status ${signUp.status}`);

        const registerOptions = await api('/api/auth/passkey/generate-register-options?name=Smoke');
        // biome-ignore lint/suspicious/noExplicitAny: WebAuthn options JSON from the API
        const options = registerOptions.body as any;
        record(
          'registration options carry the derived RP ID',
          registerOptions.ok && options?.rp?.id === 'localhost',
          `rp.id=${options?.rp?.id ?? 'missing'}`,
        );

        const credential = (await navigator.credentials.create({
          publicKey: {
            ...options,
            challenge: b64urlToBuffer(options.challenge),
            user: { ...options.user, id: b64urlToBuffer(options.user.id) },
            excludeCredentials: (options.excludeCredentials ?? []).map(
              // biome-ignore lint/suspicious/noExplicitAny: WebAuthn options JSON from the API
              (entry: any) => ({ ...entry, id: b64urlToBuffer(entry.id) }),
            ),
          },
        })) as PublicKeyCredential;
        const attestation = credential.response as AuthenticatorAttestationResponse;
        const verifiedRegistration = await post('/api/auth/passkey/verify-registration', {
          name: 'Smoke',
          response: {
            id: credential.id,
            rawId: bufferToB64url(credential.rawId),
            type: credential.type,
            clientExtensionResults: credential.getClientExtensionResults(),
            response: {
              clientDataJSON: bufferToB64url(attestation.clientDataJSON),
              attestationObject: bufferToB64url(attestation.attestationObject),
              transports: attestation.getTransports?.() ?? [],
            },
          },
        });
        record(
          'virtual authenticator enrolment verified by the API',
          verifiedRegistration.ok,
          `status ${verifiedRegistration.status}`,
        );

        const listed = await api('/api/auth/passkey/list-user-passkeys');
        record(
          'enrolled passkey listed on the account',
          Array.isArray(listed.body) && listed.body.length === 1,
          `count ${Array.isArray(listed.body) ? listed.body.length : 'not-a-list'}`,
        );

        const signOut = await post('/api/auth/sign-out', {});
        const sessionAfterSignOut = await api('/api/auth/get-session');
        record(
          'signed out before passkey sign-in',
          signOut.ok && !sessionAfterSignOut.body,
          `sign-out ${signOut.status}`,
        );

        const authenticateOptions = await api('/api/auth/passkey/generate-authenticate-options');
        // biome-ignore lint/suspicious/noExplicitAny: WebAuthn options JSON from the API
        const authOptions = authenticateOptions.body as any;
        record(
          'authentication options carry the derived RP ID',
          authenticateOptions.ok && authOptions?.rpId === 'localhost',
          `rpId=${authOptions?.rpId ?? 'missing'}`,
        );

        const assertion = (await navigator.credentials.get({
          publicKey: {
            ...authOptions,
            challenge: b64urlToBuffer(authOptions.challenge),
            allowCredentials: (authOptions.allowCredentials ?? []).map(
              // biome-ignore lint/suspicious/noExplicitAny: WebAuthn options JSON from the API
              (entry: any) => ({ ...entry, id: b64urlToBuffer(entry.id) }),
            ),
          },
        })) as PublicKeyCredential;
        const assertionResponse = assertion.response as AuthenticatorAssertionResponse;
        const verifiedAuthentication = await post('/api/auth/passkey/verify-authentication', {
          response: {
            id: assertion.id,
            rawId: bufferToB64url(assertion.rawId),
            type: assertion.type,
            clientExtensionResults: assertion.getClientExtensionResults(),
            response: {
              clientDataJSON: bufferToB64url(assertionResponse.clientDataJSON),
              authenticatorData: bufferToB64url(assertionResponse.authenticatorData),
              signature: bufferToB64url(assertionResponse.signature),
              userHandle: assertionResponse.userHandle
                ? bufferToB64url(assertionResponse.userHandle)
                : null,
            },
          },
        });
        record(
          'passkey sign-in verified by the API',
          verifiedAuthentication.ok,
          `status ${verifiedAuthentication.status}`,
        );

        const session = await api('/api/auth/get-session');
        const sessionEmail = (session.body as { user?: { email?: string } } | null)?.user?.email;
        record(
          'passkey sign-in established the account session',
          sessionEmail === accountEmail,
          `session user ${sessionEmail ?? 'none'}`,
        );

        return steps;
      },
      { email, password },
    );
    for (const step of result) check(step.name, step.ok, step.detail);
    // Better Auth user deletion is not enabled on this server, so the
    // throwaway account is removed straight from the database it was
    // created in (passkey/session/account rows cascade from user).
    // "user" lives in the auth schema (migration 0064); pin the
    // namespace search_path or a bare client hits 42P01 on a
    // database whose role has no pinned search_path (fresh CI).
    const cleanup = new Client({
      connectionString: process.env.DATABASE_URL,
      options: '-c search_path=app,auth,system,public,pg_temp',
    });
    try {
      await cleanup.connect();
      const deleted = await cleanup.query('DELETE FROM "user" WHERE email = $1', [email]);
      check('throwaway account deleted', deleted.rowCount === 1, `rows ${deleted.rowCount}`);
    } finally {
      await cleanup.end().catch(() => undefined);
    }
  } finally {
    await browser.close().catch(() => undefined);
  }
} catch (error) {
  check(
    'passkey ceremony completed',
    false,
    error instanceof Error ? error.message : String(error),
  );
  if (serverLog.trim()) console.error(`--- spawned server log (tail) ---\n${serverLog}`);
} finally {
  server.kill();
  await server.exited.catch(() => undefined);
}

if (failures > 0) {
  console.error(`passkey-ceremony-e2e: ${failures} failure(s)`);
  process.exit(1);
}
console.log('passkey-ceremony-e2e: enrol + sign-in ceremony verified through the real API');
