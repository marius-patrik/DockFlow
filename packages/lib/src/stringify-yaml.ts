import { stringify } from 'yaml';

/** Serialise a value as a YAML document with a trailing newline, the
 * on-disk shape for Dockflow-owned config/data files. Canonical home
 * is @dockflow/lib (shared core); the client path re-exports it. */
export function stringifyYaml(value: unknown): string {
  return stringify(value, { lineWidth: 0 });
}
