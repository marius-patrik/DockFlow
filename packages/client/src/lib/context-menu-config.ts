/** Canonical implementation lives in @dockflow/lib (context-menu
 * registry + config layer); this shim keeps client import paths
 * stable. Import from '@dockflow/lib/context-menu-config' in new
 * code. */
export * from '@dockflow/lib/context-menu-config';
