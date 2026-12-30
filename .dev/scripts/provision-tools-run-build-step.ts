import { spawnSync } from 'node:child_process';

export function runBuildStep(
  label: string,
  bin: string,
  args: string[],
  cwd: string,
  env: Record<string, string> = {},
): void {
  const result = spawnSync(bin, args, {
    cwd,
    encoding: 'utf8',
    timeout: 1_800_000,
    maxBuffer: 64 * 1024 * 1024,
    env: { ...process.env, ...env },
  });
  if (result.status !== 0) {
    const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim().split('\n');
    throw new Error(
      `${label} failed (exit ${result.status ?? result.error?.message ?? 'unknown'}):\n${output.slice(-20).join('\n')}`,
    );
  }
}
