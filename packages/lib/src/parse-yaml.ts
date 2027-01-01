import { parse } from 'yaml';

/** Parse a YAML document (repo config/data files are YAML; see
 * .agents/requirements/yaml-swap.md). Bundlers hand over raw text; Bun
 * imports .yaml pre-parsed, which passes through unchanged. Canonical
 * home is @dockflow/lib (shared core); the client path re-exports it. */
export function parseYaml<T>(text: string | T): T {
  // uniqueKeys is the yaml default; state it explicitly — a duplicate
  // map key is a fused-merge artefact and must throw, never last-wins.
  return (typeof text === 'string' ? parse(text, { uniqueKeys: true }) : text) as T;
}
