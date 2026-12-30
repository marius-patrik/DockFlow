import type { BrowserHost } from './browser-host-types';

const unregistered = (): never => {
  throw new Error('Browser host not registered: server browser API unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const browserHostState: { host: BrowserHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    useApi: unregistered,
    openPanel: () => {},
    openFileInEditor: () => {},
    openDocumentFile: () => {},
    isDocumentPath: () => false,
    setSelectedFile: () => {},
  },
};
