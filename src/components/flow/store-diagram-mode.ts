/** Persist the diagram editor mode (best-effort). */
export function storeDiagramMode(mode: 'visual' | 'code'): void {
  try {
    localStorage.setItem('dockflow-diagram-mode', mode);
  } catch {
    // mode preference is best-effort
  }
}
