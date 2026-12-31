/** Deep-clone a value if it is plain JSON, else return undefined. */

import type { JsonValue } from './configuration-defaults-types';

const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

export function cloneJsonValue(value: unknown): JsonValue | undefined {
  if (value === null || typeof value === 'boolean' || typeof value === 'string') {
    return value;
  }
  if (typeof value === 'number') return Number.isFinite(value) ? value : undefined;
  if (Array.isArray(value)) {
    const out: JsonValue[] = [];
    for (const item of value) {
      const cloned = cloneJsonValue(item);
      if (cloned === undefined) return undefined;
      out.push(cloned);
    }
    return out;
  }
  if (typeof value === 'object' && value !== null) {
    const proto = Object.getPrototypeOf(value) as unknown;
    if (proto !== Object.prototype && proto !== null) return undefined;
    const out: { [key: string]: JsonValue } = {};
    for (const [key, item] of Object.entries(value)) {
      if (FORBIDDEN_KEYS.has(key)) return undefined;
      const cloned = cloneJsonValue(item);
      if (cloned === undefined) return undefined;
      out[key] = cloned;
    }
    return out;
  }
  return undefined;
}
