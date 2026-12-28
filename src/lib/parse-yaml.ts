import { parse } from 'yaml';

/** Parse a YAML document (repo config/data files are YAML; see
 * .agents/notes/plans/yaml-swap.md). Bundlers hand over raw text; Bun
 * imports .yaml pre-parsed, which passes through unchanged. */
export function parseYaml<T>(text: string | T): T {
  return (typeof text === 'string' ? parse(text) : text) as T;
}
