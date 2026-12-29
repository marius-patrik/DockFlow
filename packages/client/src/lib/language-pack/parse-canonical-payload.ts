/**
 * Parse a canonical payload (PLAN row 75) back to flat messages plus the
 * namespace each key came from. A key appearing in two modules, a
 * non-string value, or a `__proto__` key refuses the payload loudly —
 * never a silent last-wins merge.
 */
export interface ParsedCanonicalPayload {
  messages: Record<string, string>;
  namespaces: Record<string, string>;
  modules: string[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function parseCanonicalPayload(parsed: unknown): ParsedCanonicalPayload {
  if (!isRecord(parsed) || !isRecord(parsed.contents)) {
    throw new Error('Language pack payload has no "contents" modules');
  }
  const messages: Record<string, string> = {};
  const namespaces: Record<string, string> = {};
  const modules: string[] = [];
  for (const [moduleName, moduleMessages] of Object.entries(parsed.contents)) {
    if (!isRecord(moduleMessages)) {
      throw new Error(`Language pack module "${moduleName}" is not a message map`);
    }
    modules.push(moduleName);
    const namespace = moduleName.replace(/^dockflow\//, '');
    for (const [key, value] of Object.entries(moduleMessages)) {
      if (key === '__proto__') throw new Error('"__proto__" key refused');
      if (typeof value !== 'string') {
        throw new Error(`Message "${key}" in "${moduleName}" is not a string`);
      }
      if (key in messages) {
        throw new Error(`Message "${key}" appears in more than one module`);
      }
      messages[key] = value;
      namespaces[key] = namespace;
    }
  }
  return { messages, namespaces, modules: modules.sort() };
}
