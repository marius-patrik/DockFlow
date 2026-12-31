/** Typst function name a style serialises to, e.g. `dockflow-style-title`. */
export function typstStyleFunction(id: string): string {
  return `dockflow-style-${id}`;
}
