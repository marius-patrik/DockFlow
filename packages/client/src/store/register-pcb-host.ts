import { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine';
import type {
  PcbApi,
  PcbClient,
  PcbMutationProcedure,
  PcbOutputs,
  PcbQueryProcedure,
} from '@dockflow/plugin-pcb/components/pcb-host/pcb-host-types';
import { registerPcbHost } from '@dockflow/plugin-pcb/components/pcb-host/register-pcb-host';
import { useMemo } from 'react';
import { PanelEmpty } from '@/components/PanelStates';
import { useSession } from '@/lib/auth-client';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import './register-shell-host';

/**
 * Register the client shell as the PCB plugin's host (session, the
 * typed kicad tRPC surface, the imperative view3d client and browser
 * tab opening): the PCB panel lives in @dockflow/plugin-pcb and
 * imports @dockflow/lib directly, never the client or another
 * plugin. Imported by the panel registry before the plugin module,
 * so registration happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions/queryKey keep the shell's cache
 * keys. The compile-time checks assert every declared procedure
 * name against the real router's kicad sub-routers, so router drift
 * fails typecheck here instead of at runtime. Answers are the
 * router's own shapes; the plugin declares the fields it reads, so
 * the adapters cast each procedure once.
 */
type DeclaredGraphics = keyof PcbOutputs['graphics'];
type RouterGraphics = keyof RouterOutputs['kicad']['graphics'];
type DeclaredLibraries = keyof PcbOutputs['libraries'];
type RouterLibraries = keyof RouterOutputs['kicad']['libraries'];
type DeclaredOutput = keyof PcbOutputs['output'];
type RouterOutput = keyof RouterOutputs['kicad']['output'];
type DeclaredProject = keyof PcbOutputs['project'];
type RouterProject = keyof RouterOutputs['kicad']['project'];
type DeclaredProjectHome = keyof PcbOutputs['projectHome'];
type RouterProjectHome = keyof RouterOutputs['kicad']['projectHome'];
type DeclaredSchematicChecks = keyof PcbOutputs['schematicChecks'];
type RouterSchematicChecks = keyof RouterOutputs['kicad']['schematicChecks'];
type DeclaredScripting = keyof PcbOutputs['scripting'];
type RouterScripting = keyof RouterOutputs['kicad']['scripting'];
type DeclaredSpice = keyof PcbOutputs['spice'];
type RouterSpice = keyof RouterOutputs['kicad']['spice'];
type DeclaredTransfer = keyof PcbOutputs['transfer'];
type RouterTransfer = keyof RouterOutputs['kicad']['transfer'];
type DeclaredVerify = keyof PcbOutputs['verify'];
type RouterVerify = keyof RouterOutputs['kicad']['verify'];
type DeclaredZones = keyof PcbOutputs['zones'];
type RouterZones = keyof RouterOutputs['kicad']['zones'];
type DeclaredLifecycle = keyof PcbOutputs['project']['lifecycle'];
type RouterLifecycle = keyof RouterOutputs['kicad']['project']['lifecycle'];

// Every declared procedure exists on the router.
type ProcedureChecks = [
  DeclaredGraphics extends RouterGraphics ? true : never,
  DeclaredLibraries extends RouterLibraries ? true : never,
  DeclaredOutput extends RouterOutput ? true : never,
  DeclaredProject extends RouterProject ? true : never,
  DeclaredProjectHome extends RouterProjectHome ? true : never,
  DeclaredSchematicChecks extends RouterSchematicChecks ? true : never,
  DeclaredScripting extends RouterScripting ? true : never,
  DeclaredSpice extends RouterSpice ? true : never,
  DeclaredTransfer extends RouterTransfer ? true : never,
  DeclaredVerify extends RouterVerify ? true : never,
  DeclaredZones extends RouterZones ? true : never,
  DeclaredLifecycle extends RouterLifecycle ? true : never,
];
const procedureChecks: ProcedureChecks = [
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
  true,
];

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): PcbQueryProcedure<I, O> {
  return procedure as PcbQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): PcbMutationProcedure<I, O> {
  return procedure as PcbMutationProcedure<I, O>;
}

registerPcbHost({
  useSession: () => {
    const { data, isPending } = useSession();
    return { data: data ?? null, isPending };
  },
  usePcbApi: () => {
    const trpc = useTRPC();
    return useMemo<PcbApi>(
      () => ({
        kicad: {
          graphics: {
            add: mutation(trpc.kicad.graphics.add),
            outlineFromDxf: mutation(trpc.kicad.graphics.outlineFromDxf),
          },
          libraries: {
            search: query(trpc.kicad.libraries.search),
            fetchRepository: mutation(trpc.kicad.libraries.fetchRepository),
            migrateLegacy: mutation(trpc.kicad.libraries.migrateLegacy),
          },
          output: {
            runJob: mutation(trpc.kicad.output.runJob),
            fabBundle: mutation(trpc.kicad.output.fabBundle),
            variantBundle: mutation(trpc.kicad.output.variantBundle),
          },
          project: {
            archive: mutation(trpc.kicad.project.archive),
            lifecycle: {
              planNew: mutation(trpc.kicad.project.lifecycle.planNew),
              planSaveAs: mutation(trpc.kicad.project.lifecycle.planSaveAs),
              legacyMigration: mutation(trpc.kicad.project.lifecycle.legacyMigration),
              snapshot: mutation(trpc.kicad.project.lifecycle.snapshot),
              pathVariables: mutation(trpc.kicad.project.lifecycle.pathVariables),
            },
          },
          projectHome: {
            scanUserTemplates: mutation(trpc.kicad.projectHome.scanUserTemplates),
          },
          schematicChecks: {
            ercProject: mutation(trpc.kicad.schematicChecks.ercProject),
          },
          scripting: {
            run: mutation(trpc.kicad.scripting.run),
            cli: mutation(trpc.kicad.scripting.cli),
            discoverPlugins: query(trpc.kicad.scripting.discoverPlugins),
          },
          spice: {
            run: mutation(trpc.kicad.spice.run),
            sweep: mutation(trpc.kicad.spice.sweep),
          },
          transfer: {
            exportDxf: mutation(trpc.kicad.transfer.exportDxf),
            exportStep: mutation(trpc.kicad.transfer.exportStep),
            exportIdf: mutation(trpc.kicad.transfer.exportIdf),
            exportSvg: mutation(trpc.kicad.transfer.exportSvg),
            importAltiumProject: mutation(trpc.kicad.transfer.importAltiumProject),
            importDxf: mutation(trpc.kicad.transfer.importDxf),
            importEagleBoard: mutation(trpc.kicad.transfer.importEagleBoard),
            importEagleLibrary: mutation(trpc.kicad.transfer.importEagleLibrary),
            importEagleSchematic: mutation(trpc.kicad.transfer.importEagleSchematic),
            importEasyEda: mutation(trpc.kicad.transfer.importEasyEda),
            importGedaSchematic: mutation(trpc.kicad.transfer.importGedaSchematic),
            importIdf: mutation(trpc.kicad.transfer.importIdf),
            importImage: mutation(trpc.kicad.transfer.importImage),
            importNetlist: mutation(trpc.kicad.transfer.importNetlist),
            importPadsBoard: mutation(trpc.kicad.transfer.importPadsBoard),
            importStep: mutation(trpc.kicad.transfer.importStep),
          },
          verify: {
            fixtures: query(trpc.kicad.verify.fixtures),
            run: mutation(trpc.kicad.verify.run),
            roundTrip: mutation(trpc.kicad.verify.roundTrip),
          },
          zones: {
            refill: mutation(trpc.kicad.zones.refill),
          },
        },
      }),
      [trpc],
    );
  },
  usePcbClient: () => {
    const client = useTRPCClient();
    return useMemo<PcbClient>(
      () => ({
        kicad: {
          view3d: {
            enclosure: {
              query: (input) => client.kicad.view3d.enclosure.query(input as never),
            },
            model: {
              query: (input) => client.kicad.view3d.model.query(input as never),
            },
          },
        },
      }),
      [client],
    );
  },
  openBrowserTab: (options) => openBrowserTab(options),
  panelEmpty: PanelEmpty,
});
