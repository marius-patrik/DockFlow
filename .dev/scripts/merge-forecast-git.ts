export function git(args: string[], cwd: string): string {
  const result = Bun.spawnSync(['git', ...args], { cwd, stdout: 'pipe', stderr: 'pipe' });
  return result.exitCode === 0 ? result.stdout.toString() : '';
}
