import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';
import type { Board, BoardGraphic } from '../../functions/board';
import type { PcmPackage } from '../../functions/library-manager';
import type { ModelMesh } from '../../functions/model-mesh';
import type { ProjectTemplate } from '../../functions/project-templates';
import type { Schematic } from '../../functions/schematic';
import type { SymbolDef } from '../../functions/symbol-library';

/** Signed-in user the PCB panel gate needs. */
export interface PcbSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey keep the cache keys identical to the shell's. Input is
 * the procedure's own options object; output shapes are declared
 * below for the fields the panel reads, and the client glue asserts
 * every declared procedure name against the real router, so drift
 * fails typecheck at registration, never at runtime.
 */
export interface PcbQueryProcedure<Input, Output> {
  queryOptions: (
    input?: Input | undefined,
    options?: Partial<UseQueryOptions<Output, Error, Output, readonly unknown[]>>,
  ) => UseQueryOptions<Output, Error, Output, readonly unknown[]> & {
    queryKey: readonly unknown[];
  };
  queryKey: (input?: Partial<Input>) => readonly unknown[];
}

/** One server mutation procedure, same registration contract as queries. */
export interface PcbMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input | void>,
  ) => UseMutationOptions<Output, Error, Input | void>;
}

/**
 * Procedure input: the server procedure's own options object (board /
 * schematic payloads, file text, job options), named per procedure
 * in the router; the client glue asserts each procedure exists.
 */
export type PcbInput = Record<string, unknown>;

/** One generated file a download answer carries. */
export interface PcbDownloadFile {
  filename: string;
  content: string;
}

/** graphics.add / graphics.outlineFromDxf answer. */
export interface PcbGraphicsAnswer {
  board: Board;
  report: { message: string };
}

/** libraries.fetchRepository answer. */
export interface PcbRepositoryAnswer {
  packages: PcmPackage[];
  errors: unknown[];
}

/** libraries.migrateLegacy answer. */
export interface PcbLegacyLibrariesAnswer {
  report: string[];
  [key: string]: unknown;
}

/** output.runJob / fabBundle / variantBundle answer. */
export interface PcbOutputAnswer {
  zip: { filename: string; base64: string };
  files: unknown[];
  fingerprint: string;
  preflight: { ok: boolean };
}

/** project.archive answer. */
export interface PcbArchiveAnswer {
  filename: string;
  base64: string;
}

/** project.lifecycle.planNew answer. */
export interface PcbPlanNewAnswer {
  ok: boolean;
  name: string;
  directory: string;
  templateId: string;
  files: string[];
  errors: string[];
}

/** project.lifecycle.planSaveAs answer. */
export interface PcbPlanSaveAsAnswer {
  name: string;
  directory: string;
  relinked: string[];
  files: Array<{ path: string }>;
}

/** project.lifecycle.snapshot answer. */
export interface PcbSnapshotAnswer {
  id: string;
  label: string;
  createdAt: number;
  files: Array<{ path: string; hash: string; bytes: number }>;
}

/** project.lifecycle.pathVariables answer. */
export interface PcbPathVariablesAnswer {
  variables: Array<{
    name: string;
    scope: string;
    shadowsGlobal: boolean;
    value: string;
  }>;
  errors: string[];
}

/** project.lifecycle.legacyMigration answer. */
export interface PcbLegacyMigrationAnswer {
  converted: number;
  guidance: number;
  entries: Array<{
    path: string;
    kind: string;
    target: string | null;
    action: string;
    notes: string[];
  }>;
}

/** projectHome.scanUserTemplates answer. */
export interface PcbUserTemplatesAnswer {
  templates: Array<{ template: ProjectTemplate }>;
  errors: Array<{ directory: string; message: string }>;
}

/** scripting.run answer. */
export interface PcbScriptRunAnswer {
  output: string;
  logs: string[];
  error: string | null;
  applied: number;
  durationMs: number;
  warnings: string[];
  registered: Array<{ name: string; description: string }>;
  board: Board;
}

/** scripting.cli answer. */
export interface PcbScriptCliAnswer {
  exitCode: number;
  stdout: string;
  files: PcbDownloadFile[];
}

/** spice.sweep answer (spice.run is cast to the panel's RunOutcome). */
export interface PcbSpiceSweepAnswer {
  runs: Array<{
    label: string;
    traces: Array<{ name: string; values: number[] }>;
    operatingPoint: Record<string, number>;
  }>;
}

/**
 * transfer.* answer: the imported design plus its conversion report.
 * Fields are declared for every member the panel reads; the index
 * signature keeps importer-specific extras reachable without a cast.
 */
export interface PcbTransferAnswer {
  board: Board;
  schematic: Schematic;
  symbols: SymbolDef[];
  footprints: unknown[];
  documents: unknown[];
  graphics: BoardGraphic[];
  reportText: string;
  widthMm: number;
  file: PcbDownloadFile;
  files: PcbDownloadFile[];
  [key: string]: unknown;
}

/** verify.run answer. */
export interface PcbVerifyRunAnswer {
  passed: number;
  failed: number;
  checks: Array<{ id: string; pass: boolean; label: string; detail: string }>;
  golden: Array<{ name: string; actualHash: string; match: boolean }>;
}

/** verify.roundTrip answer. */
export interface PcbRoundTripAnswer {
  name: string;
  info: {
    kind: string;
    version?: string | null;
    kicadMajor?: number | null;
    generator?: string | null;
  };
  ok: boolean;
  uuidsStable: boolean;
  unknownNodesPreserved: boolean;
  nanometrePrecision: boolean;
  diacriticsPreserved: boolean;
  before: unknown;
  after: unknown;
  upgrade: { notes: string[] };
  errors: string[];
}

/** zones.refill answer. */
export interface PcbZonesRefillAnswer {
  board: Board;
  reports: Array<{ filledAreaMm2: number; islandsRemoved: number }>;
}

/** libraries.search catalogue entry. */
export interface PcbLibrarySearchItem {
  libId: string;
  description: string;
  keywords: string;
  kind: string;
  datasheet: string;
  model3d: string;
  favourite: boolean;
}

/** scripting.discoverPlugins answer. */
export interface PcbPluginDiscovery {
  problems: string[];
  plugins: Array<{
    identifier: string;
    name: string;
    version: string;
    scope: string;
    licence: string;
    sources: Record<string, string>;
    commands: Array<{ name: string; description: string; entry: string }>;
  }>;
}

/** verify.fixtures catalogue entry. */
export interface PcbFixture {
  name: string;
  verifies: string;
  bytes: number;
}

/** view3d.enclosure / view3d.model imperative query answer. */
export interface PcbView3dAnswer {
  meshes: ModelMesh[];
  opacity?: number;
  diagnostics: string[];
}

/** Imperative view3d query: options-in, meshes-out. */
export interface PcbClientProcedure {
  query: (input?: PcbInput) => Promise<PcbView3dAnswer>;
}

/** Declared kicad outputs, asserted against the real router at
 * registration (client store/register-pcb-host). */
export interface PcbOutputs {
  graphics: { add: PcbGraphicsAnswer; outlineFromDxf: PcbGraphicsAnswer };
  libraries: {
    search: PcbLibrarySearchItem[];
    fetchRepository: PcbRepositoryAnswer;
    migrateLegacy: PcbLegacyLibrariesAnswer;
  };
  output: {
    runJob: PcbOutputAnswer;
    fabBundle: PcbOutputAnswer;
    variantBundle: PcbOutputAnswer;
  };
  project: {
    archive: PcbArchiveAnswer;
    lifecycle: {
      planNew: PcbPlanNewAnswer;
      planSaveAs: PcbPlanSaveAsAnswer;
      legacyMigration: PcbLegacyMigrationAnswer;
      snapshot: PcbSnapshotAnswer;
      pathVariables: PcbPathVariablesAnswer;
    };
  };
  projectHome: { scanUserTemplates: PcbUserTemplatesAnswer };
  schematicChecks: { ercProject: unknown };
  scripting: {
    run: PcbScriptRunAnswer;
    cli: PcbScriptCliAnswer;
    discoverPlugins: PcbPluginDiscovery;
  };
  spice: { run: unknown; sweep: PcbSpiceSweepAnswer };
  transfer: {
    exportDxf: PcbTransferAnswer;
    exportStep: PcbTransferAnswer;
    exportIdf: PcbTransferAnswer;
    exportSvg: PcbTransferAnswer;
    importAltiumProject: PcbTransferAnswer;
    importDxf: PcbTransferAnswer;
    importEagleBoard: PcbTransferAnswer;
    importEagleLibrary: PcbTransferAnswer;
    importEagleSchematic: PcbTransferAnswer;
    importEasyEda: PcbTransferAnswer;
    importGedaSchematic: PcbTransferAnswer;
    importIdf: PcbTransferAnswer;
    importImage: PcbTransferAnswer;
    importNetlist: PcbTransferAnswer;
    importPadsBoard: PcbTransferAnswer;
    importStep: PcbTransferAnswer;
  };
  verify: {
    fixtures: PcbFixture[];
    run: PcbVerifyRunAnswer;
    roundTrip: PcbRoundTripAnswer;
  };
  zones: { refill: PcbZonesRefillAnswer };
  view3d: { enclosure: PcbView3dAnswer; model: PcbView3dAnswer };
}

/**
 * Server kicad API the PCB panel syncs through: every procedure the
 * panel calls, named as in the kicad router. The client registers
 * the tRPC-backed implementation; the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface PcbApi {
  kicad: {
    graphics: {
      add: PcbMutationProcedure<PcbInput, PcbOutputs['graphics']['add']>;
      outlineFromDxf: PcbMutationProcedure<PcbInput, PcbOutputs['graphics']['outlineFromDxf']>;
    };
    libraries: {
      search: PcbQueryProcedure<PcbInput, PcbOutputs['libraries']['search']>;
      fetchRepository: PcbMutationProcedure<PcbInput, PcbOutputs['libraries']['fetchRepository']>;
      migrateLegacy: PcbMutationProcedure<PcbInput, PcbOutputs['libraries']['migrateLegacy']>;
    };
    output: {
      runJob: PcbMutationProcedure<PcbInput, PcbOutputs['output']['runJob']>;
      fabBundle: PcbMutationProcedure<PcbInput, PcbOutputs['output']['fabBundle']>;
      variantBundle: PcbMutationProcedure<PcbInput, PcbOutputs['output']['variantBundle']>;
    };
    project: {
      archive: PcbMutationProcedure<PcbInput, PcbOutputs['project']['archive']>;
      lifecycle: {
        planNew: PcbMutationProcedure<PcbInput, PcbOutputs['project']['lifecycle']['planNew']>;
        planSaveAs: PcbMutationProcedure<
          PcbInput,
          PcbOutputs['project']['lifecycle']['planSaveAs']
        >;
        legacyMigration: PcbMutationProcedure<
          PcbInput,
          PcbOutputs['project']['lifecycle']['legacyMigration']
        >;
        snapshot: PcbMutationProcedure<PcbInput, PcbOutputs['project']['lifecycle']['snapshot']>;
        pathVariables: PcbMutationProcedure<
          PcbInput,
          PcbOutputs['project']['lifecycle']['pathVariables']
        >;
      };
    };
    projectHome: {
      scanUserTemplates: PcbMutationProcedure<
        PcbInput,
        PcbOutputs['projectHome']['scanUserTemplates']
      >;
    };
    schematicChecks: {
      ercProject: PcbMutationProcedure<PcbInput, PcbOutputs['schematicChecks']['ercProject']>;
    };
    scripting: {
      run: PcbMutationProcedure<PcbInput, PcbOutputs['scripting']['run']>;
      cli: PcbMutationProcedure<PcbInput, PcbOutputs['scripting']['cli']>;
      discoverPlugins: PcbQueryProcedure<PcbInput, PcbOutputs['scripting']['discoverPlugins']>;
    };
    spice: {
      run: PcbMutationProcedure<PcbInput, PcbOutputs['spice']['run']>;
      sweep: PcbMutationProcedure<PcbInput, PcbOutputs['spice']['sweep']>;
    };
    transfer: {
      exportDxf: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['exportDxf']>;
      exportStep: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['exportStep']>;
      exportIdf: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['exportIdf']>;
      exportSvg: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['exportSvg']>;
      importAltiumProject: PcbMutationProcedure<
        PcbInput,
        PcbOutputs['transfer']['importAltiumProject']
      >;
      importDxf: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importDxf']>;
      importEagleBoard: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importEagleBoard']>;
      importEagleLibrary: PcbMutationProcedure<
        PcbInput,
        PcbOutputs['transfer']['importEagleLibrary']
      >;
      importEagleSchematic: PcbMutationProcedure<
        PcbInput,
        PcbOutputs['transfer']['importEagleSchematic']
      >;
      importEasyEda: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importEasyEda']>;
      importGedaSchematic: PcbMutationProcedure<
        PcbInput,
        PcbOutputs['transfer']['importGedaSchematic']
      >;
      importIdf: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importIdf']>;
      importImage: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importImage']>;
      importNetlist: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importNetlist']>;
      importPadsBoard: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importPadsBoard']>;
      importStep: PcbMutationProcedure<PcbInput, PcbOutputs['transfer']['importStep']>;
    };
    verify: {
      fixtures: PcbQueryProcedure<void, PcbOutputs['verify']['fixtures']>;
      run: PcbMutationProcedure<void, PcbOutputs['verify']['run']>;
      roundTrip: PcbMutationProcedure<PcbInput, PcbOutputs['verify']['roundTrip']>;
    };
    zones: {
      refill: PcbMutationProcedure<PcbInput, PcbOutputs['zones']['refill']>;
    };
  };
}

/** Imperative tRPC client half (view3d model parsing). */
export interface PcbClient {
  kicad: {
    view3d: {
      enclosure: PcbClientProcedure;
      model: PcbClientProcedure;
    };
  };
}

/**
 * The client shell's half of the PCB panel, registered by the client
 * before the panel loads (store/register-pcb-host): session, the
 * server kicad API above, the imperative view3d client and browser
 * tab opening and the shell-owned empty state. Shell components (ColorPicker, NumericInput, Tip,
 * FormErrorSummary, PanelSidebar, PanelSkeleton, PanelStates, ui
 * button/input/dialog) and shell functions (account mirror, context
 * target, form errors, keybindings, number format, omnibar, profile
 * sync, toolbar) live in @dockflow/lib and are imported directly;
 * the active panel and language come from the lib shell host. Every
 * member has a signed-out / local-only default, so the panel
 * degrades before/without registration (core boots with the plugin
 * absent); unregistered procedures error typed.
 */
export interface PcbHost {
  useSession: () => { data: PcbSession | null | undefined; isPending: boolean };
  usePcbApi: () => PcbApi;
  usePcbClient: () => PcbClient;
  openBrowserTab: (options: { url: string }) => void;
  /** Shell-owned empty state (Hairline scene illustration stays in
   * the client vendor tree, so the shell registers it here). */
  panelEmpty: ComponentType<{
    kind?: 'nothing-yet' | 'no-results' | 'all-done' | 'offline' | 'no-data';
    title: string;
    description?: string | undefined;
    shortcutHint?: string;
    children?: ReactNode;
  }>;
}
