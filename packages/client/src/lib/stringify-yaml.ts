import { stringify } from 'yaml';

/** Serialise a value as a YAML document with a trailing newline, the
 * on-disk shape for Dockflow-owned config/data files. */
export function stringifyYaml(value: unknown): string {
  return stringify(value, { lineWidth: 0 });
}
