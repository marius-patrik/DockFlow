import type { SshRunResult } from './ssh-runner';
import { isRunResult } from './ssh-runner-is-run-result';

/** Extract the classified run result from a startTunnel rejection. */
export function tunnelFailureResult(caught: unknown): SshRunResult {
  const runResult = (caught as { runResult?: unknown } | null)?.runResult;
  if (isRunResult(runResult)) return runResult;
  return {
    exitCode: 1,
    stdout: '',
    stderr: caught instanceof Error ? caught.message : 'SSH tunnel failed',
  };
}
