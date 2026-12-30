/** True for the remainder of the task in which an edge area closed:
 * Dockview's forced active-panel switch (layout + active events, in
 * either order) must not be recorded as a genuine area change. A real
 * user activation arrives in a later task, after the microtask reset. */
export let suppressTargetRecord = false;

export function setSuppressTargetRecord(next: boolean) {
  suppressTargetRecord = next;
}
