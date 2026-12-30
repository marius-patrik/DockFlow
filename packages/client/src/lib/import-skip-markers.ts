import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { validateSkipMarker } from './validate-skip-marker';
import type { SkipMarker } from './video-chapters';

export function importSkipMarkers(
  json: string,
  durationSec = 0,
): { markers: SkipMarker[]; errors: string[] } {
  let parsed: unknown;
  try {
    parsed = JSON.parse(json);
  } catch (error) {
    ignoreCaughtError(
      'import skip markers',
      error,
      'unparseable JSON is the invalid-input outcome',
    );
    return { markers: [], errors: ['not valid JSON'] };
  }
  const list = (parsed as { markers?: unknown })?.markers;
  if (!Array.isArray(list)) return { markers: [], errors: ['expected {version, markers[]}'] };
  const markers: SkipMarker[] = [];
  const errors: string[] = [];
  for (const entry of list as SkipMarker[]) {
    const problems = validateSkipMarker(entry, durationSec);
    if (problems.length > 0) errors.push(`${entry?.id ?? '?'}: ${problems.join(', ')}`);
    else markers.push({ ...entry, source: 'manual' });
  }
  markers.sort((a, b) => a.startSec - b.startSec);
  return { markers, errors };
}
