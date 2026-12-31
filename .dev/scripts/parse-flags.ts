import { BackupError } from './backup-core';

/** Minimal `--flag value` / `--flag` parser shared by both CLIs. */
export function parseFlags(
  argv: string[],
  spec: Record<string, 'value' | 'boolean'>,
): Record<string, string | boolean> {
  const out: Record<string, string | boolean> = {};
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i]!;
    if (!arg.startsWith('--')) throw new BackupError(`unexpected argument: ${arg}`);
    const name = arg.slice(2);
    const kind = spec[name];
    if (!kind) throw new BackupError(`unknown flag --${name}`);
    if (kind === 'boolean') {
      out[name] = true;
    } else {
      const value = argv[i + 1];
      if (value === undefined || value.startsWith('--')) {
        throw new BackupError(`--${name} requires a value`);
      }
      out[name] = value;
      i++;
    }
  }
  return out;
}
