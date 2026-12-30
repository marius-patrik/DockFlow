import { DEFAULTS, type LoadThresholds } from './load-aware';

function parseEnvNumber(env: Record<string, string | undefined>, name: string): number | null {
  const raw = env[name];
  if (raw === undefined || raw === '') return null;
  const value = Number(raw);
  if (!Number.isFinite(value) || value < 0)
    throw new Error(`${name}=${JSON.stringify(raw)} is not a non-negative number`);
  return value;
}

export function parseLoadThresholds(
  env: Record<string, string | undefined> = process.env,
): LoadThresholds {
  const gate = env.DOCKFLOW_LOAD_GATE?.toLowerCase();
  const maxLoad1 = parseEnvNumber(env, 'DOCKFLOW_LOAD_MAX_LOAD1');
  const minMemMb = parseEnvNumber(env, 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_MB');
  return {
    enabled: !(gate === '0' || gate === 'off' || gate === 'false'),
    maxLoad1PerCpu:
      parseEnvNumber(env, 'DOCKFLOW_LOAD_MAX_LOAD1_PER_CPU') ?? DEFAULTS.maxLoad1PerCpu,
    maxLoad1,
    minAvailableMemPct:
      parseEnvNumber(env, 'DOCKFLOW_LOAD_MIN_AVAILABLE_MEM_PCT') ?? DEFAULTS.minAvailableMemPct,
    minAvailableMemBytes: minMemMb === null ? 0 : minMemMb * 1024 * 1024,
    pollMs: parseEnvNumber(env, 'DOCKFLOW_LOAD_POLL_MS') ?? DEFAULTS.pollMs,
  };
}
