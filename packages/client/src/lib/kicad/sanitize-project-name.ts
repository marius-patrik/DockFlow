/** KiCad-safe project name: word chars, dots and dashes; never empty. */
export function sanitizeProjectName(name: string): string {
  const clean = name
    .trim()
    .replace(/\.(kicad_pro|kicad_sch|kicad_pcb)$/i, '')
    .replace(/[^\w.-]+/g, '_')
    .replace(/^[._-]+|[._-]+$/g, '');
  return clean || 'untitled';
}
