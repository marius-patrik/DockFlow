import { root } from './typecheck';
import { tscBin } from './typecheck-tsc-bin';

export async function runTsc(args: string[]): Promise<{ code: number; out: string }> {
  const proc = Bun.spawn([tscBin(), ...args], { cwd: root, stdout: 'pipe', stderr: 'pipe' });
  const [out, err, code] = await Promise.all([
    new Response(proc.stdout).text(),
    new Response(proc.stderr).text(),
    proc.exited,
  ]);
  return { code, out: `${out}${err}` };
}
