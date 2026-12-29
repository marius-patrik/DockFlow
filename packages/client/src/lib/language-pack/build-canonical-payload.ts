/**
 * Build the canonical payload (PLAN row 75): deterministic, sorted
 * `contents` modules grouped by namespace, VS Code `{name}` placeholders
 * (i18next `{{name}}` converts on the way in), header array first.
 * Same messages in -> byte-identical payload out, so exports diff clean.
 */
import { canonicalNamespaceForKey } from './canonical-namespace-for-key';

export interface CanonicalPayload {
  '': string[];
  contents: Record<string, Record<string, string>>;
}

export interface BuildCanonicalPayloadOptions {
  header?: string[];
  namespaceForKey?: (key: string) => string;
}

export function buildCanonicalPayload(
  messages: Record<string, string>,
  options: BuildCanonicalPayloadOptions = {},
): CanonicalPayload {
  const namespaceForKey = options.namespaceForKey ?? canonicalNamespaceForKey;
  const modules = new Map<string, Record<string, string>>();
  for (const key of Object.keys(messages).sort()) {
    if (!key.trim() || key === '__proto__') throw new Error(`Invalid message key "${key}"`);
    const value = messages[key];
    if (typeof value !== 'string') throw new Error(`Message "${key}" is not a string`);
    const moduleName = `dockflow/${namespaceForKey(key)}`;
    const moduleMessages = modules.get(moduleName) ?? {};
    moduleMessages[key] = value.replace(/\{\{\s*([A-Za-z0-9_]+)\s*\}\}/g, '{$1}');
    modules.set(moduleName, moduleMessages);
  }
  const contents: Record<string, Record<string, string>> = {};
  for (const moduleName of [...modules.keys()].sort()) {
    contents[moduleName] = modules.get(moduleName) as Record<string, string>;
  }
  return {
    '': options.header ?? ['Dockflow language pack. Edit freely; reinstall to apply.'],
    contents,
  };
}

/** Namespaces a canonical payload carries, sorted (manifest projection). */
export function canonicalNamespaces(messages: Record<string, string>): string[] {
  return [...new Set(Object.keys(messages).map(canonicalNamespaceForKey))].sort();
}
