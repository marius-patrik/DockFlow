/** Control panel (options bar) contents per tool/selection (§23). */
export function controlPanelContents(tool: string, selectionCount: number): string[] {
  const base = ['fill', 'stroke', 'stroke-weight', 'opacity'];
  if (tool === 'text' || tool === 'type-path') return ['font', 'font-size', 'align', ...base];
  if (tool === 'paintbrush' || tool === 'pencil') return ['brush', 'fidelity', ...base];
  if (selectionCount > 1) return [...base, 'align', 'distribute', 'pathfinder'];
  if (selectionCount === 1) return [...base, 'transform', 'arrange', 'effects'];
  return ['document-setup', 'preferences', 'artboards'];
}
