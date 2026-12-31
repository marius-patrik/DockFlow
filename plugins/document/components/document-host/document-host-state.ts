import type { DocumentHost } from './document-host-types';

const unregistered = (): never => {
  throw new Error('Document host not registered: server document API unavailable');
};

const unregisteredProcedure = { query: unregistered, mutate: unregistered };

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const documentHostState: { host: DocumentHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    usePdfApi: () => ({
      readFile: unregistered,
      upload: unregistered,
      annotationsList: unregistered,
      annotationsCreate: unregistered,
      annotationsDelete: unregistered,
      annotationsUpdate: unregistered,
      toolsInspect: unregistered,
      toolsReorder: unregistered,
      toolsRedactCover: unregistered,
      toolsRedactRasterized: unregistered,
      toolsRotate: unregistered,
      toolsSplit: unregistered,
      toolsMerge: unregistered,
      toolsFillForm: unregistered,
    }),
    useDocumentApi: () => ({
      document: {
        state: { get: unregisteredProcedure, save: unregisteredProcedure },
        tools: unregisteredProcedure,
        readFile: unregisteredProcedure,
        writeFile: unregisteredProcedure,
        upload: unregisteredProcedure,
        convert: unregisteredProcedure,
        compileTypst: unregisteredProcedure,
        pdf: { extractText: unregisteredProcedure },
        typst: {
          serialize: unregisteredProcedure,
          applyPreamble: unregisteredProcedure,
          parse: unregisteredProcedure,
        },
        insert: {
          picturePrepare: unregisteredProcedure,
          chartRefreshLink: unregisteredProcedure,
        },
        proofing: { analyze: unregisteredProcedure },
        draw: { recognize: unregisteredProcedure },
      },
    }),
    runDocumentCommand: () => false,
    useActivePanelId: () => null,
    getActivePanelId: () => null,
    monaco: {
      languages: {
        getLanguages: () => [],
        register: () => undefined,
        setMonarchTokensProvider: () => undefined,
      },
    },
    useMonacoTheme: () => 'vs',
    useMonacoOptions: () => ({}),
    registerMonacoClipboard: () => () => undefined,
    loadUntitledCodeEditor: async () => ({ default: () => null }),
  },
};
