import type { CodeHost } from './code-host-types';

const unregistered = (): never => {
  throw new Error('Code host not registered: server diagnostics API unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const codeHostState: { host: CodeHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useTrpc: unregistered,
    useClient: unregistered,
    useOpenFile: () => () => {},
    useRecentFiles: () => [],
    useDirtyFiles: () => ({}),
    useReadonlyFile: () => false,
    toggleReadonlyFile: () => null,
    setDirtyFile: () => {},
    editorPanelId: (path) => `editor:${path}`,
    closePanelById: () => {},
    openPanel: () => {},
    useCodeApi: () => ({
      diagnosticsQueryKey: ['code-host-unregistered'],
      fetchDiagnostics: unregistered,
    }),
    openFileInEditor: () => {},
    requestLineReveal: () => {},
    revealInExplorer: () => {},
    fileTypeIcon: () => null,
    folderTypeIcon: () => null,
  },
};
