import { isLocalHost } from './is-local-host';
import { SEED_E2E_USAGE, type SeedE2eGuard, type ServingEnv } from './serving-host';

function targetHost(raw: string | undefined): string | null {
  if (!raw?.trim()) return null;
  try {
    return new URL(raw.trim()).hostname || null;
  } catch {
    return null;
  }
}

/**
 * Parse + enforce the e2e seed flags against the target named by
 * `DOCKFLOW_URL` (default http://127.0.0.1:5173) and `DATABASE_URL`.
 * Throws with the usage line on any refusal; returns the approved
 * guard on success.
 */
export function parseSeedE2eArgs(args: string[], env: ServingEnv): SeedE2eGuard {
  let apply = false;
  let confirmLiveHost = false;
  for (const arg of args) {
    if (arg === '--apply') apply = true;
    else if (arg === '--confirm-live-host') confirmLiveHost = true;
    else throw new Error(`ci-seed-e2e: unknown flag ${arg}\n${SEED_E2E_USAGE}`);
  }
  if (!apply) throw new Error(`ci-seed-e2e: refusing to seed without --apply\n${SEED_E2E_USAGE}`);
  const hosts = [
    targetHost(env.DOCKFLOW_URL ?? 'http://127.0.0.1:5173'),
    targetHost(env.DATABASE_URL),
  ].filter((host): host is string => host !== null);
  const live = hosts.some((host) => !isLocalHost(host));
  if (live && !confirmLiveHost) {
    throw new Error(
      `ci-seed-e2e: target host(s) ${hosts.join(', ')} are non-localhost (live); ` +
        `pass --confirm-live-host to seed a live host\n${SEED_E2E_USAGE}`,
    );
  }
  return { apply: true, confirmLiveHost, live, hosts };
}
