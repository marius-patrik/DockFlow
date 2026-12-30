export function gitOk(args: string[], cwd?: string): boolean {
  return (
    Bun.spawnSync(['git', ...args], {
      ...(cwd !== undefined ? { cwd } : {}),
      stdout: 'pipe',
      stderr: 'pipe',
    }).exitCode === 0
  );
}
