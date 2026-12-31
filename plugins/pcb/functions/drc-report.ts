import type { DrcMarker } from './board';

export function drcReport(markers: DrcMarker[], format: 'text' | 'json' | 'html'): string {
  if (format === 'json') return JSON.stringify({ markers }, null, 2);
  if (format === 'html') {
    const rows = markers
      .map(
        (marker) =>
          `<tr><td>${marker.severity}</td><td>${marker.rule}</td><td>${marker.message.replace(/</g, '&lt;')}</td></tr>`,
      )
      .join('');
    return `<!doctype html><title>DRC report</title><h1>DRC: ${markers.length} marker(s)</h1><table>${rows}</table>`;
  }
  if (markers.length === 0) return 'DRC clean: no markers.';
  return markers
    .map(
      (marker) =>
        `[${marker.severity}] ${marker.rule}${marker.x !== undefined ? ` @ ${marker.x},${marker.y}` : ''}: ${marker.message}`,
    )
    .join('\n');
}
