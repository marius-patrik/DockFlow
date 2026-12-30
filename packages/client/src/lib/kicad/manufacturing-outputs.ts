import type { OutputFile } from './manufacturing';
import type { preflight } from './preflight';

export { assemblyDrawing } from './assembly-drawing';
export { fabricationDrawing } from './fabrication-drawing';
export { plotLayer } from './plot-layer';

// --- Fab preset packs ---------------------------------------------------------
export type FabPresetId = 'kicad' | 'jlcpcb' | 'pcbway' | 'aisler' | 'eurocircuits';

export interface FabPreset {
  id: FabPresetId;
  name: string;
  description: string;
  /** Gerber extension per KiCad layer suffix. */
  extensions: Record<string, string>;
  drillName: string;
  positionName: string;
  separateDrill: boolean;
}

export const FAB_PRESETS: FabPreset[] = [
  {
    id: 'kicad',
    name: 'KiCad default',
    description: 'KiCad naming: <project>-<layer>.gbr, PTH/NPTH drill.',
    extensions: {},
    drillName: '{project}-PTH.drl',
    positionName: 'positions.csv',
    separateDrill: true,
  },
  {
    id: 'jlcpcb',
    name: 'JLCPCB',
    description:
      'Protel-style extensions (.GTL/.GBL/.GTS/.GBS/.GTO/.GBO/.GTP/.GBP/.GKO), combined drill.',
    extensions: {
      F_Cu: 'GTL',
      B_Cu: 'GBL',
      F_Mask: 'GTS',
      B_Mask: 'GBS',
      F_Silkscreen: 'GTO',
      B_Silkscreen: 'GBO',
      F_Paste: 'GTP',
      B_Paste: 'GBP',
      Edge_Cuts: 'GKO',
    },
    drillName: '{project}.DRL',
    positionName: '{project}-pos.csv',
    separateDrill: false,
  },
  {
    id: 'pcbway',
    name: 'PCBWay',
    description: 'Protel-style extensions, separate PTH/NPTH drill.',
    extensions: {
      F_Cu: 'GTL',
      B_Cu: 'GBL',
      F_Mask: 'GTS',
      B_Mask: 'GBS',
      F_Silkscreen: 'GTO',
      B_Silkscreen: 'GBO',
      F_Paste: 'GTP',
      B_Paste: 'GBP',
      Edge_Cuts: 'GML',
    },
    drillName: '{project}-PTH.drl',
    positionName: 'positions.csv',
    separateDrill: true,
  },
  {
    id: 'aisler',
    name: 'Aisler',
    description: 'KiCad naming with combined drill, ready for Aisler upload.',
    extensions: {},
    drillName: '{project}.drl',
    positionName: 'positions.csv',
    separateDrill: false,
  },
  {
    id: 'eurocircuits',
    name: 'Eurocircuits',
    description: 'Eurocircuits layer codes (.top/.bot/.smt/.smb/.sst/.ssb/.outline).',
    extensions: {
      F_Cu: 'top',
      B_Cu: 'bot',
      F_Mask: 'smt',
      B_Mask: 'smb',
      F_Silkscreen: 'sst',
      B_Silkscreen: 'ssb',
      F_Paste: 'spt',
      B_Paste: 'spb',
      Edge_Cuts: 'outline',
    },
    drillName: '{project}.drd',
    positionName: 'positions.csv',
    separateDrill: false,
  },
];

// --- Job sets + variant bundles -------------------------------------------------
export type JobKind =
  'fab' | 'assembly' | 'drawings' | 'ipc2581' | 'odb' | 'plots' | 'bom' | 'ibom';

export interface OutputJob {
  name: string;
  kinds: JobKind[];
  preset?: FabPresetId | undefined;
  directory?: string | undefined;
}

export const BUILTIN_JOBS: OutputJob[] = [
  { name: 'Fabrication (JLCPCB)', kinds: ['fab'], preset: 'jlcpcb', directory: 'fab' },
  { name: 'Fabrication (KiCad)', kinds: ['fab'], preset: 'kicad', directory: 'fab' },
  { name: 'Assembly', kinds: ['assembly', 'bom', 'ibom'], directory: 'assembly' },
  {
    name: 'Full release',
    kinds: ['fab', 'assembly', 'drawings', 'ipc2581', 'odb', 'plots', 'bom', 'ibom'],
    preset: 'jlcpcb',
    directory: 'release',
  },
];

export interface JobResult {
  name: string;
  files: OutputFile[];
  fingerprint: string;
  preflight: ReturnType<typeof preflight>;
  manifest: string;
}
