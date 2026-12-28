/** Persisted diagram editor mode; visual is the default. */
export function loadDiagramMode(): 'visual' | 'code' {
  try {
    return localStorage.getItem('dockflow-diagram-mode') === 'code' ? 'code' : 'visual';
  } catch {
    return 'visual';
  }
}
