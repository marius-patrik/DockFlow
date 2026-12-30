import type { ErcMarker } from './schematic';

export function ercReport(markers: ErcMarker[], format: 'text' | 'json'): string {
  if (format === 'json') {
    return `${JSON.stringify(
      {
        errors: markers.filter((m) => m.severity === 'error').length,
        warnings: markers.filter((m) => m.severity === 'warning').length,
        markers,
      },
      null,
      2,
    )}\n`;
  }
  const lines = markers.map(
    (marker) =>
      `${marker.severity.toUpperCase()} [${marker.rule}]${marker.reference ? ` ${marker.reference}:` : ''} ${marker.message}`,
  );
  return `${lines.length ? lines.join('\n') : 'ERC clean'}\n`;
}
