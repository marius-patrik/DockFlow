import type { DiagramHost } from './diagram-host-types';

const unregistered = (): never => {
  throw new Error('Diagram host not registered: server diagrams unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const diagramHostState: { host: DiagramHost } = {
  host: {
    useSession: () => ({ data: null }),
    useDiagramsApi: () => ({
      listQueryKey: ['diagram-host-unregistered'],
      list: unregistered,
      create: unregistered,
      update: unregistered,
      delete: unregistered,
      get: unregistered,
    }),
    useDiagramRequest: () => null,
    loadMonaco: () =>
      Promise.resolve({
        useMonacoTheme: () => 'vs-dark',
        useMonacoOptions: (overrides) => ({ ...overrides }),
        registerMonacoClipboard: () => () => {},
      }),
  },
};
