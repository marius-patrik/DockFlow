/** Strangler shim: canonical implementation (and the one settings save
 * queue + server base state) lives in @dockflow/lib/settings-save-queue.
 * A second copy here gave the shell its own queue and base version, so
 * shell sync raced Preferences panel saves and 409'd against its own
 * writes. Import from '@dockflow/lib/settings-save-queue' in new code. */
export * from '@dockflow/lib/settings-save-queue';
