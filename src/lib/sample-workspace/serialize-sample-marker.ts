import type { SampleMarker } from './sample-marker';

export function serializeSampleMarker(marker: SampleMarker): string {
  return JSON.stringify(marker);
}
