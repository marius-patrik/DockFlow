/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shared Clipper boolean closure for the pcb plugin extraction,
 * issue #319; vector consumes the same helper). Import from
 * '@dockflow/lib/clipper-boolean' in new code. */
export * from '@dockflow/lib/clipper-boolean';
