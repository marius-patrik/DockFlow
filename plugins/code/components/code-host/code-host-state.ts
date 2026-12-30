import type { CodeHost } from './code-host-types';

const unregistered = (): never => {
  throw new Error('Code host not registered: server code API unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const codeHostState: { host: CodeHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useTrpc: unregistered,
    useClient: unregistered,
    openPanel: () => {},
    openFileInEditor: () => {},
    closePanelById: () => {},
    editorPanelId: (path) => `editor:${path}`,
    useOpenFile: () => () => {},
    useRecentFiles: () => [],
    useReadonlyFile: () => false,
    toggleReadonlyFile: () => null,
    setDirtyFile: () => {},
    useDirtyFiles: () => ({}),
    requestExplorerReveal: () => {},
    FileTypeIcon: () => null,
    FolderTypeIcon: () => null,
  },
};
