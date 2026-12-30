/**
 * Passkey sign-in verification harness (issue #255).
 *
 *   bun .dev/scripts/passkey-verify.ts --origin https://desktop.example.ts.net:8443
 *   bun .dev/scripts/passkey-verify.ts --origin <origin> --server http://127.0.0.1:5173
 *
 * Probes the live server's `authProviders` tRPC query (the same fact
 * the sign-in UI reads) and runs the pure verdict in
 * packages/server/src/passkey-sign-in-verification.ts over it.
 * This proves the server half only: RP config resolved and the
 * ceremony origin accepted. It cannot run the authenticator
 * ceremony, so its best verdict is `ready` with
 * `liveVerified: false` — the desktop sign-in itself stays a human
 * step, named in `nextStep`. Exit 0 ready, 1 blocked, 2 usage or
 * probe failure. Browser facts a server-side probe cannot see
 * (WebAuthn support, enrolment count) are reported as assumptions,
 * never as observed checks.
 */
import { passkeySignInVerification } from '../../packages/server/src/passkey-sign-in-verification';
import type { PasskeyConfig } from '../../packages/server/src/resolve-passkey-config';

function argValue(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

interface AuthProviders {
  passkey: boolean;
  passkeyOrigins: string[];
}

/** tRPC query envelope, with or without a transformer wrapper. */
export function parseAuthProviders(payload: unknown): AuthProviders {
  const data = (payload as { result?: { data?: unknown } })?.result?.data;
  const providers = (
    data && typeof data === 'object' && 'json' in data
      ? (data as { json: unknown }).json
      : data
  ) as Partial<AuthProviders> | undefined;
  if (!providers || typeof providers.passkey !== 'boolean') {
    throw new Error('authProviders response carries no passkey flag');
  }
  return {
    passkey: providers.passkey,
    passkeyOrigins: Array.isArray(providers.passkeyOrigins)
      ? providers.passkeyOrigins.filter((origin): origin is string => typeof origin === 'string')
      : [],
  };
}

export function configFromProviders(providers: AuthProviders): PasskeyConfig | undefined {
  if (!providers.passkey || providers.passkeyOrigins.length === 0) return undefined;
  const rpId = new URL(providers.passkeyOrigins[0] as string).hostname;
  return { rpId, origins: providers.passkeyOrigins, source: 'derived' };
}

if (import.meta.main) {
  const origin = argValue('--origin');
  const server = (argValue('--server') ?? 'http://127.0.0.1:5173').replace(/\/+$/, '');
  if (!origin) {
    console.error(
      'usage: bun .dev/scripts/passkey-verify.ts --origin <ceremony-origin> [--server <url>]',
    );
    process.exit(2);
  }
  let providers: AuthProviders;
  try {
    const response = await fetch(`${server}/api/trpc/authProviders`, {
      signal: AbortSignal.timeout(10000),
    });
    if (!response.ok) throw new Error(`authProviders HTTP ${response.status}`);
    providers = parseAuthProviders(await response.json());
  } catch (error) {
    console.error(`passkey-verify: probe of ${server} failed: ${String(error)}`);
    process.exit(2);
  }
  const url = new URL(origin);
  const verdict = passkeySignInVerification({
    config: configFromProviders(providers),
    currentOrigin: url.origin,
    isSecureContext:
      url.protocol === 'https:' ||
      url.hostname === 'localhost' ||
      url.hostname.endsWith('.localhost'),
    // Assumed, not observed: a server-side probe cannot see the
    // desktop browser. The ceremony itself proves both.
    hasPublicKeyCredential: true,
    enrolledPasskeyCount: null,
    ceremony: null,
  });
  console.log(
    JSON.stringify(
      {
        ...verdict,
        assumed: ['hasPublicKeyCredential (desktop browser)', 'enrolledPasskeyCount (not queried)'],
        probed: { server, passkey: providers.passkey, passkeyOrigins: providers.passkeyOrigins },
      },
      null,
      2,
    ),
  );
  process.exit(verdict.status === 'ready' ? 0 : 1);
}
