import { createElement } from 'react';
import type {
  PcbApi,
  PcbClient,
  PcbHost,
  PcbMutationProcedure,
  PcbQueryProcedure,
} from './pcb-host-types';

/** Unregistered query: pending forever is wrong, so it errors typed. */
function unregisteredQuery<Input, Output>(): PcbQueryProcedure<Input, Output> {
  return {
    queryOptions: () => ({
      queryKey: ['pcb-host-unregistered'],
      queryFn: async (): Promise<Output> => {
        throw new Error('PCB host is not registered');
      },
    }),
    queryKey: () => ['pcb-host-unregistered'],
  } as PcbQueryProcedure<Input, Output>;
}

function unregisteredMutation<Input, Output>(): PcbMutationProcedure<Input, Output> {
  return {
    mutationOptions: (options) => ({
      ...options,
      mutationFn: async (): Promise<Output> => {
        throw new Error('PCB host is not registered');
      },
    }),
  } as PcbMutationProcedure<Input, Output>;
}

const unregisteredApi: PcbApi = {
  kicad: {
    graphics: {
      add: unregisteredMutation(),
      outlineFromDxf: unregisteredMutation(),
    },
    libraries: {
      search: unregisteredQuery(),
      fetchRepository: unregisteredMutation(),
      migrateLegacy: unregisteredMutation(),
    },
    output: {
      runJob: unregisteredMutation(),
      fabBundle: unregisteredMutation(),
      variantBundle: unregisteredMutation(),
    },
    project: {
      archive: unregisteredMutation(),
      lifecycle: {
        planNew: unregisteredMutation(),
        planSaveAs: unregisteredMutation(),
        legacyMigration: unregisteredMutation(),
        snapshot: unregisteredMutation(),
        pathVariables: unregisteredMutation(),
      },
    },
    projectHome: {
      scanUserTemplates: unregisteredMutation(),
    },
    schematicChecks: {
      ercProject: unregisteredMutation(),
    },
    scripting: {
      run: unregisteredMutation(),
      cli: unregisteredMutation(),
      discoverPlugins: unregisteredQuery(),
    },
    spice: {
      run: unregisteredMutation(),
      sweep: unregisteredMutation(),
    },
    transfer: {
      exportDxf: unregisteredMutation(),
      exportStep: unregisteredMutation(),
      exportIdf: unregisteredMutation(),
      exportSvg: unregisteredMutation(),
      importAltiumProject: unregisteredMutation(),
      importDxf: unregisteredMutation(),
      importEagleBoard: unregisteredMutation(),
      importEagleLibrary: unregisteredMutation(),
      importEagleSchematic: unregisteredMutation(),
      importEasyEda: unregisteredMutation(),
      importGedaSchematic: unregisteredMutation(),
      importIdf: unregisteredMutation(),
      importImage: unregisteredMutation(),
      importNetlist: unregisteredMutation(),
      importPadsBoard: unregisteredMutation(),
      importStep: unregisteredMutation(),
    },
    verify: {
      fixtures: unregisteredQuery(),
      run: unregisteredMutation(),
      roundTrip: unregisteredMutation(),
    },
    zones: {
      refill: unregisteredMutation(),
    },
  },
};

const unregisteredClient: PcbClient = {
  kicad: {
    view3d: {
      enclosure: {
        query: async () => {
          throw new Error('PCB host is not registered');
        },
      },
      model: {
        query: async () => {
          throw new Error('PCB host is not registered');
        },
      },
    },
  },
};

/** Mutable registry behind register/get (one module, so every plugin
 * consumer shares the single registered host). */
export const pcbHostState: { host: PcbHost } = {
  host: {
    useSession: () => ({ data: null, isPending: false }),
    usePcbApi: () => unregisteredApi,
    usePcbClient: () => unregisteredClient,
    openBrowserTab: () => {},
    panelEmpty: ({ title, description, children }) =>
      createElement(
        'div',
        { 'data-panel-state': true },
        createElement('p', null, title),
        description ? createElement('p', null, description) : null,
        children,
      ),
  },
};
