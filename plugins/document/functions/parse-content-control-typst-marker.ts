import type { ContentControl } from './content-controls';
import { normalizeContentControl } from './normalize-content-control';

/** Recover a control from a Typst metadata marker, or null. */
export function parseContentControlTypstMarker(text: string): ContentControl | null {
  const match = /dockflow-content-control:([^")]+)/.exec(text);
  if (!match?.[1]) return null;
  try {
    return normalizeContentControl(JSON.parse(decodeURIComponent(match[1])));
  } catch {
    // Corrupt/foreign marker payload: no control to recover.
    return null;
  }
}
