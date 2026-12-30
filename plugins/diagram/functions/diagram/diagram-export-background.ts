type DiagramExportBackground = 'theme' | 'transparent' | 'white' | 'black';

/** Resolve the configured export background to a paint colour, or null
 * for transparent (no background painted). */
export function diagramExportBackground(
  choice: DiagramExportBackground | (string & {}),
  themeBackground: string,
): string | null {
  if (choice === 'transparent') return null;
  if (choice === 'white') return '#ffffff';
  if (choice === 'black') return '#000000';
  return themeBackground;
}
