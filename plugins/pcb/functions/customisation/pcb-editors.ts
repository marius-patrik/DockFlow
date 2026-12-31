export type PcbEditorId =
  | 'global'
  | 'schematic'
  | 'pcb'
  | 'symbol'
  | 'footprint'
  | '3d'
  | 'calculators'
  | 'simulation'
  | 'outputs'
  | 'transfer'
  | 'libraries'
  | 'scripting'
  | 'preferences';

export const PCB_EDITORS: Array<{ id: PcbEditorId; label: string }> = [
  { id: 'global', label: 'All editors' },
  { id: 'schematic', label: 'Schematic' },
  { id: 'pcb', label: 'PCB' },
  { id: 'symbol', label: 'Symbol' },
  { id: 'footprint', label: 'Footprint' },
  { id: '3d', label: '3D' },
  { id: 'calculators', label: 'Calculators' },
  { id: 'simulation', label: 'Simulation' },
  { id: 'outputs', label: 'Outputs' },
  { id: 'transfer', label: 'Transfer' },
  { id: 'libraries', label: 'Libraries' },
  { id: 'scripting', label: 'Scripting' },
  { id: 'preferences', label: 'Preferences' },
];

export interface PcbCommand {
  id: string;
  label: string;
  editor: PcbEditorId;
  category: string;
  /** Dockflow preset binding ('' = unbound by default, still rebindable). */
  dockflowBinding: string;
  /** KiCad-default preset binding. */
  kicadBinding: string;
  description: string;
  keywords: string[];
}

export const cmd = (
  id: string,
  label: string,
  editor: PcbEditorId,
  category: string,
  dockflowBinding: string,
  kicadBinding: string,
  description: string,
  keywords: string[] = [],
): PcbCommand => ({
  id,
  label,
  editor,
  category,
  dockflowBinding,
  kicadBinding,
  description,
  keywords,
});
