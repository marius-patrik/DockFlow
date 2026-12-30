import type { TeeSlave } from './video-sout';

/** ffmpeg tee grammar. `onfail=ignore` on every slave: one dead
 * destination never takes the others down with it. Targets with
 * tee metacharacters are refused, never escaped into ambiguity. */
export function buildTeeOutput(slaves: TeeSlave[]): string {
  if (slaves.length === 0) throw new Error('Duplicate output needs at least one destination');
  return slaves
    .map((slave) => {
      if (/[|\n\r]/.test(slave.target))
        throw new Error(`Stream target must not contain | or newlines: ${slave.target}`);
      const extra = slave.options ? `:${slave.options}` : '';
      return `[f=${slave.format}${extra}:onfail=ignore]${slave.target}`;
    })
    .join('|');
}
