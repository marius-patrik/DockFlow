import { DEFAULT_JOB_WORKER_CONFIG, type JobWorkerConfig } from './job-types';

const CONFIG_ENV: Record<keyof JobWorkerConfig, string> = {
  batchSize: 'DOCKFLOW_JOBS_BATCH_SIZE',
  leaseMs: 'DOCKFLOW_JOBS_LEASE_MS',
  pollMs: 'DOCKFLOW_JOBS_POLL_MS',
};

/**
 * Worker tunables from env, mirroring the outbox relay:
 * `DOCKFLOW_JOBS_POLL_MS=0` disables the worker on this instance
 * (a dedicated worker host runs it instead) and returns null.
 * Invalid values throw — a worker that cannot run as configured
 * must say so, not guess.
 */
export function resolveJobWorkerConfig(
  env: Record<string, string | undefined>,
): JobWorkerConfig | null {
  const config = { ...DEFAULT_JOB_WORKER_CONFIG };
  for (const key of Object.keys(CONFIG_ENV) as Array<keyof JobWorkerConfig>) {
    const raw = env[CONFIG_ENV[key]]?.trim();
    if (raw === undefined || raw === '') continue;
    const value = Number(raw);
    if (!Number.isSafeInteger(value) || value < 0) {
      throw new Error(`jobs worker: ${CONFIG_ENV[key]} must be a non-negative integer, got ${raw}`);
    }
    config[key] = value;
  }
  if (config.batchSize < 1) throw new Error('jobs worker: batchSize must be at least 1');
  if (config.leaseMs < 1) throw new Error('jobs worker: leaseMs must be at least 1');
  return config.pollMs === 0 ? null : config;
}
