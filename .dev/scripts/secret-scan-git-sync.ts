export function gitSync(root: string, args: string[], input?: string): Buffer {
  const proc = Bun.spawnSync(['git', ...args], {
    cwd: root,
    stdin: input === undefined ? undefined : new TextEncoder().encode(input),
    stdout: 'pipe',
    stderr: 'pipe',
  });
  if (proc.exitCode !== 0) {
    throw new Error(`git ${args[0]} failed: ${proc.stderr.toString().slice(0, 400)}`);
  }
  return Buffer.from(proc.stdout);
}
