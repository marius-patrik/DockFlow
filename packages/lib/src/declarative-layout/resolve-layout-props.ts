import type { JsonValue } from './types';

/**
 * Binding resolution for declarative layout props (renderer slice):
 * the only expressions in a layout document are
 * `"$setting:<key>"` and `"$context:<key>"`, resolved against the
 * live settings record / context keys at render time. Everything
 * else is literal JSON data, passed through unchanged. A binding
 * whose key is absent resolves to `null` (data, never a crash), so
 * an element can render its empty state.
 * Contract: .agents/requirements/declarative-layout.md
 */
export interface LayoutBindingSources {
  settings?: Record<string, unknown> | undefined;
  context?: Record<string, unknown> | undefined;
}

function resolveValue(value: JsonValue, sources: LayoutBindingSources): unknown {
  if (typeof value === 'string') {
    if (value.startsWith('$setting:')) {
      return sources.settings?.[value.slice('$setting:'.length)] ?? null;
    }
    if (value.startsWith('$context:')) {
      return sources.context?.[value.slice('$context:'.length)] ?? null;
    }
    return value;
  }
  if (Array.isArray(value)) return value.map((entry) => resolveValue(entry, sources));
  if (value !== null && typeof value === 'object') {
    return Object.fromEntries(
      Object.entries(value).map(([key, entry]) => [key, resolveValue(entry, sources)]),
    );
  }
  return value;
}

/** Resolve every binding in an element node's props record. */
export function resolveLayoutProps(
  props: Record<string, JsonValue> | undefined,
  sources: LayoutBindingSources,
): Record<string, unknown> {
  if (!props) return {};
  return Object.fromEntries(
    Object.entries(props).map(([key, value]) => [key, resolveValue(value, sources)]),
  );
}
