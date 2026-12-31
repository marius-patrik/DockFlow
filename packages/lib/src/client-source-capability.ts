import type { ClientSourceCapability } from '@dockflow/lib/music-residency-depth';

/** What this browser/device can do as a client-library source. */
export function clientSourceCapability(env: {
  hasDirectoryPicker?: boolean | undefined;
  hasIndexedDb?: boolean | undefined;
  isTauri?: boolean | undefined;
}): ClientSourceCapability {
  if (env.isTauri)
    return {
      mode: 'tauri',
      canPickFolder: true,
      canPersistHandles: true,
      canRescan: true,
      canWatch: true,
      note: 'Native folder source with filesystem watch.',
    };
  if (env.hasDirectoryPicker)
    return {
      mode: 'file-system-access',
      canPickFolder: true,
      canPersistHandles: env.hasIndexedDb === true,
      canRescan: env.hasIndexedDb === true,
      canWatch: false,
      note: 'Folder handles persist in IndexedDB; permission may need a one-click re-grant.',
    };
  return {
    mode: 'directory-input',
    canPickFolder: true,
    canPersistHandles: false,
    canRescan: false,
    canWatch: false,
    note: 'This browser cannot keep folder handles: import a folder snapshot, or upload the files to the server library instead.',
  };
}
