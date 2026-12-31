import { macHost, sshConfig } from './cleanup-branches';
import { run } from './cleanup-branches-run';

/** gh locally if logged in, else on the Mac (authenticated). */
export async function gh(args: string[]): Promise<{ code: number; out: string }> {
  const local = await run(['gh', ...args]);
  if (local.code === 0) return local;
  const quoted = args.map((a) => `'${a.replaceAll("'", "'\\''")}'`).join(' ');
  return run([
    'ssh',
    '-F',
    sshConfig,
    macHost,
    `export PATH=/opt/homebrew/bin:/usr/local/bin:$PATH; gh ${quoted}`,
  ]);
}
