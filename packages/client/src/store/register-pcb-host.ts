import { openBrowserTab } from '@dockflow/plugin-browser/functions/browser-engine';
import type {
  PcbApi,
  PcbClient,
  PcbClientProcedure,
  PcbMutationProcedure,
  PcbQueryProcedure,
} from '@dockflow/plugin-pcb/components/pcb-host/pcb-host-types';
import { registerPcbHost } from '@dockflow/plugin-pcb/components/pcb-host/register-pcb-host';
import { useMemo } from 'react';
import { useSession } from '@/lib/auth-client';
import { type RouterOutputs, useTRPC, useTRPCClient } from '@/lib/trpc';
import { PanelEmpty } from '../components/panel-empty';
import './register-shell-host';

/**
 * Register the client shell as the PCB plugin's host (session, tRPC
 * kicad API, imperative view3d client, browser tab opening): the PCB
 * panel lives in @dockflow/plugin-pcb and imports @dockflow/lib
 * directly, never the client. Imported by the panel registry before
 * the plugin module, so registration happens before it renders.
 *
 * The adapters below hand the plugin the real tRPC procedures, so
 * queryOptions/mutationOptions keep the shell's cache keys. The
 * compile-time checks assert every declared procedure name against
 * the real router's kicad namespace, so router drift fails
 * typecheck here instead of at runtime. Answers are the engines'
 * own shapes; the plugin declares the fields it reads, so the
 * adapters cast each procedure once.
 */
type Kicad = RouterOutputs['kicad'];
type Declared = PcbApi['kicad'];

// Every declared procedure exists on the router, namespace by namespace.
type NamesCheck<DeclaredNs, RouterNs> = keyof DeclaredNs extends keyof RouterNs ? true : never;
const procedureChecks: [
  NamesCheck<Declared['graphics'], Kicad['graphics']>,
  NamesCheck<Declared['libraries'], Kicad['libraries']>,
  NamesCheck<Declared['output'], Kicad['output']>,
  NamesCheck<Declared['project'], Kicad['project']>,
  NamesCheck<Declared['project']['lifecycle'], Kicad['project']['lifecycle']>,
  NamesCheck<Declared['projectHome'], Kicad['projectHome']>,
  NamesCheck<Declared['schematicChecks'], Kicad['schematicChecks']>,
  NamesCheck<Declared['scripting'], Kicad['scripting']>,
  NamesCheck<Declared['spice'], Kicad['spice']>,
  NamesCheck<Declared['transfer'], Kicad['transfer']>,
  NamesCheck<Declared['verify'], Kicad['verify']>,
  NamesCheck<Declared['zones'], Kicad['zones']>,
  NamesCheck<PcbClient['kicad']['view3d'], Kicad['view3d']>,
] = Array.from({ length: 13 }, () => true) as never;

// Referenced so the checks above are never tree-shaken out of typecheck.
void procedureChecks;

function query<I, O>(procedure: unknown): PcbQueryProcedure<I, O> {
  return procedure as PcbQueryProcedure<I, O>;
}

function mutation<I, O>(procedure: unknown): PcbMutationProcedure<I, O> {
  return procedure as PcbMutationProcedure<I, O>;
}

function clientProcedure(procedure: unknown): PcbClientProcedure {
  return procedure as PcbClientProcedure;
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
            enclosure: clientProcedure(client.kicad.view3d.enclosure),
            model: clientProcedure(client.kicad.view3d.model),
          },
        },
      }),
      [client],
    );
  },
  openBrowserTab: (options) => {
    openBrowserTab(options);
  },
  panelEmpty: PanelEmpty,
});
