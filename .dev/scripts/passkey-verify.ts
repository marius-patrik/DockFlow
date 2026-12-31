import { passkeySignInVerification } from '../../packages/server/src/passkey-sign-in-verification';
import { configFromProviders } from './config-from-providers';
import { parseAuthProviders } from './parse-auth-providers';

function argValue(name: string): string | undefined {
  const at = process.argv.indexOf(name);
  return at === -1 ? undefined : process.argv[at + 1];
}

export interface AuthProviders {
  passkey: boolean;
  passkeyOrigins: string[];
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
