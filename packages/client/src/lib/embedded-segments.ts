export interface EmbeddedSegment {
  /** Raw segment text (`token=abc` or a bare value part). */
  text: string;
  /** Parameter key for `;key=value` segments after the first, else null. */
  key: string | null;
}

/**
 * Semicolon-joined segments inside a parameter value
 * (`a=1;token=abc;b=2`): URL parsers fold everything after the first
 * `=` into one value, so a credential can hide behind a plain key.
 * The first segment is the value proper; later `key=value` segments
 * are exposed so callers can mask, strip or detect sensitive ones.
 */
export function embeddedSegments(value: string): EmbeddedSegment[] {
  return value.split(';').map((text, index) => {
    if (index === 0) return { text, key: null };
    const eq = text.indexOf('=');
    return { text, key: eq > 0 ? text.slice(0, eq).trim() : null };
  });
}
