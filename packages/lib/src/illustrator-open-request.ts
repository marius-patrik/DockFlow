/**
 * Illustrator open-by-path handoff (#1818): explorer routing for
 * .ai/.ait/.svg/.svgz/.eps/.dxf/.dwg records the workspace path here
 * and opens the Vector panel; the panel consumes the pending request
 * on mount and also listens for the event while already mounted.
 */

export const ILLUSTRATOR_OPEN_EVENT = 'dockflow:open-illustrator';

let pendingPath: string | null = null;

export function requestIllustratorOpen(path: string): void {
  pendingPath = path;
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(ILLUSTRATOR_OPEN_EVENT, { detail: { path } }));
  }
}

/** Take (and clear) the pending open path, if any. */
export function takeIllustratorOpenRequest(): string | null {
  const path = pendingPath;
  pendingPath = null;
  return path;
}
