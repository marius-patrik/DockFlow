export function git(args: string[], cwd?: string): string {
  const result = Bun.spawnSync(['git', ...args], {
    ...(cwd !== undefined ? { cwd } : {}),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (result.exitCode !== 0) {
    throw new Error(`git ${args.join(' ')} failed: ${result.stderr.toString().trim()}`);
  }
  return result.stdout.toString();
}
