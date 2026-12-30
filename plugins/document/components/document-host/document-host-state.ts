import type { DocumentHost } from './document-host-types';

const unregistered = (): never => {
  throw new Error('Document host not registered: server PDF API unavailable');
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const documentHostState: { host: DocumentHost } = {
  host: {
    useSession: () => ({ data: null }),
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
    runDocumentCommand: () => false,
  },
};
