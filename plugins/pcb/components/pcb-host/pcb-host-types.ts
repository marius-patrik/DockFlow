import type { UseMutationOptions, UseQueryOptions } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';
import type { Board, BoardGraphic } from '../../functions/board';
import type { PcmPackage } from '../../functions/library-manager';
import type { ModelMesh } from '../../functions/model-mesh';
import type { ProjectTemplate } from '../../functions/project-templates';
import type { Schematic } from '../../functions/schematic';
import type { SymbolDef } from '../../functions/symbol-library';

/** Signed-in user the PCB panel's account-scoped state needs. */
export interface PcbSession {
  user: { id: string; name?: string | null; email?: string | null };
}

/**
 * One server query procedure the panel calls through React Query:
 * the client registers the real tRPC procedure, whose queryOptions /
 * queryKey / queryFilter keep the cache keys identical to the
 * shell's. Output shapes are declared here for the fields the panel
 * reads; the client glue asserts every declared procedure name
 * against the real router, so drift fails typecheck at
 * registration, never at runtime.
 */
export interface PcbQueryProcedure<Input, Output> {
  queryOptions: (...args: Input extends void ? [] : [input: Input]) => UseQueryOptions<
    Output,
    Error,
    Output,
    readonly unknown[]
  > & {
    queryKey: readonly unknown[];
  };
  queryKey: (...args: Input extends void ? [] : [input?: Partial<Input>]) => readonly unknown[];
  queryFilter: (...args: Input extends void ? [] : [input?: Partial<Input>]) => {
    queryKey: readonly unknown[];
  };
}

/** One server mutation procedure, same registration contract as queries. */
export interface PcbMutationProcedure<Input, Output> {
  mutationOptions: (
    options?: UseMutationOptions<Output, Error, Input>,
  ) => UseMutationOptions<Output, Error, Input>;
}

/**
 * Mutation input: the server procedure's own options object (board /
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
  opacity: number;
  diagnostics: string[];
}

/** Imperative view3d query: options-in, meshes-out. */
export interface PcbClientProcedure {
  query: (input?: PcbInput) => Promise<PcbView3dAnswer>;
}

/**
 * Server kicad API the PCB panel syncs through: every procedure the
 * panel calls, named as in the kicad router (38 mutations, 3 React
 * Query queries, 2 imperative view3d queries). The client registers
 * the tRPC-backed implementation; the plugin never imports the
 * client, the auth client or the router type (multipackage
 * dependency direction).
 */
export interface PcbApi {
  kicad: {
    graphics: {
      add: PcbMutationProcedure<PcbInput, PcbGraphicsAnswer>;
      outlineFromDxf: PcbMutationProcedure<PcbInput, PcbGraphicsAnswer>;
    };
    libraries: {
      search: PcbQueryProcedure<PcbInput, PcbLibrarySearchItem[]>;
      fetchRepository: PcbMutationProcedure<PcbInput, PcbRepositoryAnswer>;
      migrateLegacy: PcbMutationProcedure<PcbInput, PcbLegacyLibrariesAnswer>;
    };
    output: {
      runJob: PcbMutationProcedure<PcbInput, PcbOutputAnswer>;
      fabBundle: PcbMutationProcedure<PcbInput, PcbOutputAnswer>;
      variantBundle: PcbMutationProcedure<PcbInput, PcbOutputAnswer>;
    };
    project: {
      archive: PcbMutationProcedure<PcbInput, PcbArchiveAnswer>;
      lifecycle: {
        planNew: PcbMutationProcedure<PcbInput, PcbPlanNewAnswer>;
        planSaveAs: PcbMutationProcedure<PcbInput, PcbPlanSaveAsAnswer>;
        legacyMigration: PcbMutationProcedure<PcbInput, PcbLegacyMigrationAnswer>;
        snapshot: PcbMutationProcedure<PcbInput, PcbSnapshotAnswer>;
        pathVariables: PcbMutationProcedure<PcbInput, PcbPathVariablesAnswer>;
      };
    };
    projectHome: {
      scanUserTemplates: PcbMutationProcedure<PcbInput, PcbUserTemplatesAnswer>;
    };
    schematicChecks: {
      ercProject: PcbMutationProcedure<PcbInput, unknown>;
    };
    scripting: {
      run: PcbMutationProcedure<PcbInput, PcbScriptRunAnswer>;
      cli: PcbMutationProcedure<PcbInput, PcbScriptCliAnswer>;
      discoverPlugins: PcbQueryProcedure<PcbInput, PcbPluginDiscovery>;
    };
    spice: {
      run: PcbMutationProcedure<PcbInput, unknown>;
      sweep: PcbMutationProcedure<PcbInput, PcbSpiceSweepAnswer>;
    };
    transfer: {
      exportDxf: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      exportStep: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      exportIdf: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      exportSvg: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importAltiumProject: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importDxf: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importEagleBoard: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importEagleLibrary: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importEagleSchematic: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importEasyEda: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importGedaSchematic: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importIdf: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importImage: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importNetlist: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importPadsBoard: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
      importStep: PcbMutationProcedure<PcbInput, PcbTransferAnswer>;
    };
    verify: {
      fixtures: PcbQueryProcedure<void, PcbFixture[]>;
      run: PcbMutationProcedure<void, PcbVerifyRunAnswer>;
      roundTrip: PcbMutationProcedure<PcbInput, PcbRoundTripAnswer>;
    };
    zones: {
      refill: PcbMutationProcedure<PcbInput, PcbZonesRefillAnswer>;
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
 * FormErrorSummary, PanelSidebar, PanelSkeleton, ui button/input/
 * dialog) and shell functions (account mirror, context target,
 * form errors, keybindings, omnibar, toolbar) live in @dockflow/lib
 * and are imported directly; the active panel comes from the lib
 * shell host. Every member has a signed-out / local-only default,
 * so the panel degrades before/without registration (core boots
 * with the plugin absent).
 */
export interface PcbHost {
  useSession: () => { data: PcbSession | null | undefined; isPending: boolean };
  usePcbApi: () => PcbApi;
  usePcbClient: () => PcbClient;
  openBrowserTab: (options: { url: string }) => void;
  /** Shell-owned empty state (Hairline scene illustration). */
  panelEmpty: ComponentType<{
    kind?: 'nothing-yet' | 'no-results' | 'all-done' | 'offline' | 'no-data';
    title: string;
    description?: string | undefined;
    shortcutHint?: string;
    children?: ReactNode;
  }>;
}
