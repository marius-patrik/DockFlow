/** Strangler shim: canonical implementation lives in @dockflow/lib/settings-save-queue
 * (preferences/appearance extraction, rows 63+64, issue #319). Import from '@dockflow/lib/settings-save-queue' in new code.
 * This must stay a re-export, never a copy: the queue and its
 * baseUpdatedAt/baseVersion trackers are singletons, and a second
 * instance here raced the Preferences panel's saves against the
 * shell account sync, 409ing settings.save (PR #1870 CI). */
export * from '@dockflow/lib/settings-save-queue';
