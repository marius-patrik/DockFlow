/**
 * Customisation, keyboard, accessibility and i18n engine for the PCB
 * designer (docs/plans/kicad-editor.md, parity §13). Pure data +
 * functions: the command catalogue with Dockflow and KiCad-default
 * keymaps, per-editor conflict detection, schematic/board colour
 * themes (including high-contrast and colour-blind-safe palettes with
 * WCAG contrast maths), the preferences model, locale-aware
 * measurement formatting, help + omnibar search, screen-reader
 * announcement builders and keyboard-only selection operations.
 * The panel registers catalogue commands in the global keybinding
 * registry (rebindable in Settings, conflict-checked there too) and
 * the server projects the same engine as `kicad.customisation.*`
 * MCP tools, so agents and humans share one contract.
 */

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

const cmd = (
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

/**
 * Every editor command the panel can run. Bindings are per editor:
 * the same key may mean different things in the schematic and PCB
 * editors (KiCad behaves the same way); a global binding conflicts
 * with every editor. The panel gates handlers on the active
 * sub-editor, so single-letter KiCad bindings never fire elsewhere.
 */
export const PCB_COMMANDS: PcbCommand[] = [
  // Global: sub-editor switching + project actions
  cmd(
    'kicad.editor.schematic',
    'Show schematic editor',
    'global',
    'Editors',
    'mod+alt+1',
    '',
    'Switch to the schematic sub-editor',
    ['sheet'],
  ),
  cmd(
    'kicad.editor.pcb',
    'Show PCB editor',
    'global',
    'Editors',
    'mod+alt+2',
    '',
    'Switch to the PCB layout sub-editor',
    ['board', 'layout'],
  ),
  cmd(
    'kicad.editor.symbol',
    'Show symbol editor',
    'global',
    'Editors',
    'mod+alt+3',
    '',
    'Switch to the symbol sub-editor',
  ),
  cmd(
    'kicad.editor.footprint',
    'Show footprint editor',
    'global',
    'Editors',
    'mod+alt+4',
    '',
    'Switch to the footprint sub-editor',
  ),
  cmd(
    'kicad.editor.3d',
    'Show 3D viewer',
    'global',
    'Editors',
    'mod+alt+5',
    'alt+3',
    'Switch to the 3D board viewer',
  ),
  cmd(
    'kicad.editor.calculators',
    'Show calculators',
    'global',
    'Editors',
    'mod+alt+6',
    '',
    'Switch to the calculator suite',
  ),
  cmd(
    'kicad.editor.simulation',
    'Show simulation',
    'global',
    'Editors',
    'mod+alt+7',
    '',
    'Switch to SPICE simulation',
  ),
  cmd(
    'kicad.editor.outputs',
    'Show outputs',
    'global',
    'Editors',
    'mod+alt+8',
    '',
    'Switch to manufacturing outputs',
    ['gerber', 'fabrication'],
  ),
  cmd(
    'kicad.editor.transfer',
    'Show transfer',
    'global',
    'Editors',
    '',
    '',
    'Switch to import/export transfer',
  ),
  cmd(
    'kicad.editor.libraries',
    'Show libraries',
    'global',
    'Editors',
    '',
    '',
    'Switch to libraries and content manager',
  ),
  cmd(
    'kicad.editor.scripting',
    'Show scripting',
    'global',
    'Editors',
    '',
    '',
    'Switch to Python scripting and CLI',
  ),
  cmd(
    'kicad.editor.preferences',
    'Show preferences',
    'global',
    'Editors',
    'mod+alt+,',
    'mod+,',
    'Switch to PCB preferences, keymaps and themes',
    ['settings', 'hotkeys', 'keybindings'],
  ),
  cmd(
    'kicad.updatePcb',
    'Update PCB from schematic',
    'global',
    'Project',
    'mod+alt+u',
    'f8',
    'Forward-annotate schematic changes onto the board',
    ['f8', 'annotation', 'sync'],
  ),
  cmd(
    'kicad.annotate',
    'Annotate schematic',
    'global',
    'Project',
    '',
    '',
    'Assign reference designators',
    ['references', 'renumber'],
  ),
  cmd(
    'kicad.archive',
    'Archive project',
    'global',
    'Project',
    '',
    '',
    'Download the project as a .zip archive',
  ),
  cmd(
    'kicad.help',
    'PCB help and hotkey reference',
    'global',
    'Help',
    'mod+alt+h',
    '',
    'Open preferences at the command and hotkey reference',
    ['manual', 'documentation'],
  ),
  // Schematic
  cmd(
    'kicad.schematic.select',
    'Select tool',
    'schematic',
    'Tools',
    'mod+alt+v',
    'escape',
    'Return to the selection tool',
  ),
  cmd(
    'kicad.schematic.addSymbol',
    'Add symbol',
    'schematic',
    'Tools',
    'mod+alt+a',
    'a',
    'Search the symbol library and place a symbol',
    ['place', 'component'],
  ),
  cmd(
    'kicad.schematic.wire',
    'Draw wire',
    'schematic',
    'Tools',
    'mod+alt+w',
    'w',
    'Draw an orthogonal wire between pins',
    ['net', 'connection'],
  ),
  cmd(
    'kicad.schematic.label',
    'Add net label',
    'schematic',
    'Tools',
    'mod+alt+l',
    'l',
    'Place a net label',
    ['net name'],
  ),
  cmd(
    'kicad.schematic.deleteTool',
    'Delete tool',
    'schematic',
    'Tools',
    '',
    'd',
    'Click items to delete them',
    ['erase'],
  ),
  cmd(
    'kicad.schematic.rotate',
    'Rotate selection',
    'schematic',
    'Edit',
    'mod+alt+r',
    'r',
    'Rotate the selected symbol by 90 degrees',
  ),
  cmd(
    'kicad.schematic.mirrorX',
    'Mirror selection horizontally',
    'schematic',
    'Edit',
    '',
    'x',
    'Mirror the selected symbol around the X axis',
    ['flip'],
  ),
  cmd(
    'kicad.schematic.mirrorY',
    'Mirror selection vertically',
    'schematic',
    'Edit',
    '',
    'y',
    'Mirror the selected symbol around the Y axis',
    ['flip'],
  ),
  cmd(
    'kicad.schematic.duplicate',
    'Duplicate selection',
    'schematic',
    'Edit',
    'mod+alt+d',
    'c',
    'Copy the selected symbol next to the original',
    ['copy'],
  ),
  cmd(
    'kicad.schematic.copy',
    'Copy selection',
    'schematic',
    'Edit',
    'mod+c',
    'mod+c',
    'Copy the selection to the clipboard (paste works across sheets and projects)',
    ['clipboard'],
  ),
  cmd(
    'kicad.schematic.cut',
    'Cut selection',
    'schematic',
    'Edit',
    'mod+x',
    'mod+x',
    'Cut the selection to the clipboard',
    ['clipboard'],
  ),
  cmd(
    'kicad.schematic.paste',
    'Paste',
    'schematic',
    'Edit',
    'mod+v',
    'mod+v',
    'Paste the clipboard at the cursor (paste special: keep or re-annotate)',
    ['clipboard'],
  ),
  cmd(
    'kicad.schematic.delete',
    'Delete selection',
    'schematic',
    'Edit',
    'delete',
    'delete',
    'Delete the selected symbol, wire or label',
    ['remove'],
  ),
  cmd(
    'kicad.schematic.editValue',
    'Edit selected value',
    'schematic',
    'Edit',
    'mod+alt+e',
    'e',
    'Edit the value field of the selected symbol',
    ['properties'],
  ),
  cmd(
    'kicad.schematic.nudgeLeft',
    'Nudge selection left',
    'schematic',
    'Edit',
    'arrowleft',
    'arrowleft',
    'Move the selection one grid step left',
    ['keyboard', 'move'],
  ),
  cmd(
    'kicad.schematic.nudgeRight',
    'Nudge selection right',
    'schematic',
    'Edit',
    'arrowright',
    'arrowright',
    'Move the selection one grid step right',
    ['keyboard', 'move'],
  ),
  cmd(
    'kicad.schematic.nudgeUp',
    'Nudge selection up',
    'schematic',
    'Edit',
    'arrowup',
    'arrowup',
    'Move the selection one grid step up',
    ['keyboard', 'move'],
  ),
  cmd(
    'kicad.schematic.nudgeDown',
    'Nudge selection down',
    'schematic',
    'Edit',
    'arrowdown',
    'arrowdown',
    'Move the selection one grid step down',
    ['keyboard', 'move'],
  ),
  cmd(
    'kicad.schematic.zoomIn',
    'Zoom in',
    'schematic',
    'View',
    'mod+alt+=',
    'f1',
    'Zoom the schematic canvas in',
  ),
  cmd(
    'kicad.schematic.zoomOut',
    'Zoom out',
    'schematic',
    'View',
    'mod+alt+-',
    'f2',
    'Zoom the schematic canvas out',
  ),
  cmd(
    'kicad.schematic.zoomFit',
    'Zoom to fit',
    'schematic',
    'View',
    'mod+alt+0',
    'home',
    'Fit the whole sheet in the canvas',
  ),
  cmd(
    'kicad.schematic.new',
    'New schematic',
    'schematic',
    'File',
    '',
    '',
    'Start an empty schematic',
  ),
  cmd(
    'kicad.schematic.import',
    'Import schematic',
    'schematic',
    'File',
    '',
    '',
    'Import a .kicad_sch file',
  ),
  cmd(
    'kicad.schematic.export',
    'Export schematic',
    'schematic',
    'File',
    '',
    '',
    'Download the schematic as .kicad_sch',
  ),
  cmd(
    'kicad.schematic.erc',
    'Export ERC report',
    'schematic',
    'Inspect',
    '',
    '',
    'Download the electrical rules check report',
    ['rules', 'markers'],
  ),
  cmd(
    'kicad.schematic.netlist',
    'Export netlist',
    'schematic',
    'File',
    '',
    '',
    'Download the KiCad netlist',
  ),
  cmd(
    'kicad.schematic.bom',
    'Export BOM',
    'schematic',
    'File',
    '',
    '',
    'Download the bill of materials as CSV',
  ),
  // PCB
  cmd(
    'kicad.pcb.select',
    'Select tool',
    'pcb',
    'Tools',
    'mod+alt+v',
    'escape',
    'Return to the selection tool',
  ),
  cmd(
    'kicad.pcb.route',
    'Route track',
    'pcb',
    'Tools',
    'mod+alt+x',
    'x',
    'Route a track between pads',
    ['track', 'routing'],
  ),
  cmd(
    'kicad.pcb.via',
    'Place via',
    'pcb',
    'Tools',
    'mod+alt+shift+v',
    'v',
    'Place a via while routing or standalone',
  ),
  cmd('kicad.pcb.zone', 'Copper zone', 'pcb', 'Tools', '', 'shift+z', 'Draw a copper pour zone', [
    'pour',
    'plane',
  ]),
  cmd(
    'kicad.pcb.outline',
    'Draw board outline',
    'pcb',
    'Tools',
    '',
    '',
    'Draw the Edge.Cuts board outline',
  ),
  cmd(
    'kicad.pcb.rotate',
    'Rotate selection',
    'pcb',
    'Edit',
    'mod+alt+r',
    'r',
    'Rotate the selected footprint',
  ),
  cmd(
    'kicad.pcb.flip',
    'Flip selection',
    'pcb',
    'Edit',
    'mod+alt+f',
    'f',
    'Flip the selected footprint to the other side',
  ),
  cmd(
    'kicad.pcb.delete',
    'Delete selection',
    'pcb',
    'Edit',
    'delete',
    'delete',
    'Delete the selected board item',
    ['remove'],
  ),
  cmd('kicad.pcb.fillZones', 'Fill all zones', 'pcb', 'Edit', '', 'b', 'Refill every copper zone', [
    'pour',
  ]),
  cmd('kicad.pcb.import', 'Import board', 'pcb', 'File', '', '', 'Import a .kicad_pcb file'),
  cmd(
    'kicad.pcb.export',
    'Export board',
    'pcb',
    'File',
    '',
    '',
    'Download the board as .kicad_pcb',
  ),
  cmd(
    'kicad.pcb.drc',
    'Export DRC report',
    'pcb',
    'Inspect',
    '',
    '',
    'Download the design rules check report',
    ['rules', 'markers'],
  ),
  cmd(
    'kicad.pcb.fabrication',
    'Fabrication outputs',
    'pcb',
    'File',
    '',
    '',
    'Download Gerber, drill and position files',
    ['gerber'],
  ),
  // Symbol / footprint editors (catalogue entries; editors own handlers)
  cmd('kicad.symbol.addPin', 'Add pin', 'symbol', 'Tools', '', 'p', 'Add a pin to the symbol'),
  cmd(
    'kicad.symbol.check',
    'Check symbol',
    'symbol',
    'Inspect',
    '',
    '',
    'Run the symbol/KLC checker',
  ),
  cmd(
    'kicad.footprint.addPad',
    'Add pad',
    'footprint',
    'Tools',
    '',
    'p',
    'Add a pad to the footprint',
  ),
  cmd(
    'kicad.footprint.check',
    'Check footprint',
    'footprint',
    'Inspect',
    '',
    '',
    'Run the footprint checker',
  ),
  cmd(
    'kicad.3d.resetView',
    'Reset 3D view',
    '3d',
    'View',
    '',
    'home',
    'Return the 3D camera to the preset view',
  ),
  cmd(
    'kicad.simulation.run',
    'Run simulation',
    'simulation',
    'Run',
    '',
    'f5',
    'Run the configured SPICE analysis',
  ),
  cmd(
    'kicad.scripting.run',
    'Run script',
    'scripting',
    'Run',
    'mod+enter',
    'mod+enter',
    'Run the Python script in the console',
  ),
];

export type KeymapPreset = 'dockflow' | 'kicad';

export interface ResolvedBinding {
  commandId: string;
  label: string;
  editor: PcbEditorId;
  binding: string;
  source: 'preset' | 'override' | 'unbound';
}

const BINDING_PATTERN =
  /^(mod\+|ctrl\+|alt\+|shift\+)*([a-z0-9]|f[1-9]|f1[0-2]|escape|delete|backspace|enter|space|home|end|arrowup|arrowdown|arrowleft|arrowright|,|\.|-|=|\/)$/;

export function validateBinding(binding: string): boolean {
  if (binding === '') return true;
  return binding.split(' ').every((stroke) => BINDING_PATTERN.test(stroke));
}

/** Resolve the full keymap: preset defaults with user overrides on top. */
export function resolveKeymap(
  preset: KeymapPreset,
  overrides: Record<string, string> = {},
): ResolvedBinding[] {
  return PCB_COMMANDS.map((command) => {
    const override = overrides[command.id];
    if (override !== undefined) {
      return {
        commandId: command.id,
        label: command.label,
        editor: command.editor,
        binding: validateBinding(override) ? override : '',
        source: override === '' ? ('unbound' as const) : ('override' as const),
      };
    }
    const binding = preset === 'kicad' ? command.kicadBinding : command.dockflowBinding;
    return {
      commandId: command.id,
      label: command.label,
      editor: command.editor,
      binding,
      source: binding === '' ? ('unbound' as const) : ('preset' as const),
    };
  });
}

export interface KeymapConflict {
  binding: string;
  editor: PcbEditorId;
  commandIds: string[];
}

/**
 * Conflicts are per editor: two commands sharing a binding conflict
 * when they live in the same editor, or when either is global (a
 * global binding is live in every editor). The same key in two
 * different sub-editors is intentional KiCad behaviour.
 */
export function findKeymapConflicts(resolved: ResolvedBinding[]): KeymapConflict[] {
  const conflicts: KeymapConflict[] = [];
  const bound = resolved.filter((entry) => entry.binding !== '');
  for (let i = 0; i < bound.length; i++) {
    for (let j = i + 1; j < bound.length; j++) {
      const a = bound[i]!;
      const b = bound[j]!;
      if (a.binding !== b.binding) continue;
      if (a.editor !== b.editor && a.editor !== 'global' && b.editor !== 'global') continue;
      const editor = a.editor === 'global' ? b.editor : a.editor;
      const existing = conflicts.find(
        (conflict) => conflict.binding === a.binding && conflict.editor === editor,
      );
      if (existing) {
        for (const id of [a.commandId, b.commandId]) {
          if (!existing.commandIds.includes(id)) existing.commandIds.push(id);
        }
      } else {
        conflicts.push({ binding: a.binding, editor, commandIds: [a.commandId, b.commandId] });
      }
    }
  }
  return conflicts.sort((a, b) => a.binding.localeCompare(b.binding));
}

/* ------------------------------------------------------------------ */
/* Colour themes                                                       */
/* ------------------------------------------------------------------ */

export interface SchematicThemeColours {
  background: string;
  grid: string;
  wire: string;
  label: string;
  symbol: string;
  text: string;
  pin: string;
  junction: string;
  selection: string;
  error: string;
  warning: string;
}

export interface BoardThemeColours {
  background: string;
  grid: string;
  ratsnest: string;
  selection: string;
  text: string;
  layers: Record<string, string>;
}

export interface PcbTheme {
  id: string;
  label: string;
  kind: 'dark' | 'light' | 'high-contrast' | 'colourblind';
  schematic: SchematicThemeColours;
  board: BoardThemeColours;
}

/** Okabe–Ito colour-blind-safe palette. */
export const COLOURBLIND_PALETTE = [
  '#e69f00',
  '#56b4e9',
  '#009e73',
  '#f0e442',
  '#0072b2',
  '#d55e00',
  '#cc79a7',
  '#000000',
] as const;

const layerSet = (colours: string[]): Record<string, string> => {
  const names = [
    'F.Cu',
    'B.Cu',
    'In1.Cu',
    'In2.Cu',
    'F.SilkS',
    'B.SilkS',
    'F.Mask',
    'B.Mask',
    'Edge.Cuts',
    'F.CrtYd',
    'B.CrtYd',
    'F.Fab',
    'B.Fab',
    'Dwgs.User',
    'Cmts.User',
  ];
  return Object.fromEntries(names.map((name, index) => [name, colours[index % colours.length]!]));
};

export const PCB_THEMES: PcbTheme[] = [
  {
    id: 'dockflow-dark',
    label: 'Dockflow Dark',
    kind: 'dark',
    schematic: {
      background: '#14161a',
      grid: '#2a2e36',
      wire: '#4da3ff',
      label: '#7dd3fc',
      symbol: '#e5e7eb',
      text: '#e5e7eb',
      pin: '#4da3ff',
      junction: '#4da3ff',
      selection: '#facc15',
      error: '#f87171',
      warning: '#fbbf24',
    },
    board: {
      background: '#101216',
      grid: '#262a32',
      ratsnest: '#78c8ff',
      selection: '#ffd24d',
      text: '#e8e8e8',
      layers: layerSet([
        '#c83434',
        '#3456c8',
        '#34c86e',
        '#c8b434',
        '#f5f5f5',
        '#c8c8c8',
        '#7a2ea0',
        '#5a2e7a',
        '#f2e33c',
        '#8a8a8a',
        '#6a6a6a',
        '#9a9a9a',
        '#7a7a7a',
        '#4da3ff',
        '#ff8a4d',
      ]),
    },
  },
  {
    id: 'dockflow-light',
    label: 'Dockflow Light',
    kind: 'light',
    schematic: {
      background: '#ffffff',
      grid: '#d9dee6',
      wire: '#0057b8',
      label: '#0057b8',
      symbol: '#1a1a1a',
      text: '#1a1a1a',
      pin: '#0057b8',
      junction: '#0057b8',
      selection: '#b45309',
      error: '#b91c1c',
      warning: '#92400e',
    },
    board: {
      background: '#f7f8fa',
      grid: '#d9dee6',
      ratsnest: '#0057b8',
      selection: '#b45309',
      text: '#1a1a1a',
      layers: layerSet([
        '#c83434',
        '#3456c8',
        '#1e8c4e',
        '#8c7a1e',
        '#333333',
        '#555555',
        '#7a2ea0',
        '#5a2e7a',
        '#8c7a1e',
        '#666666',
        '#888888',
        '#555555',
        '#777777',
        '#0057b8',
        '#c2410c',
      ]),
    },
  },
  {
    id: 'kicad-classic',
    label: 'KiCad Classic',
    kind: 'light',
    schematic: {
      background: '#ffffe0',
      grid: '#c8c8a0',
      wire: '#008400',
      label: '#0000c8',
      symbol: '#840000',
      text: '#000000',
      pin: '#840000',
      junction: '#008400',
      selection: '#c800c8',
      error: '#c80000',
      warning: '#c86400',
    },
    board: {
      background: '#000000',
      grid: '#3c3c3c',
      ratsnest: '#c8c8c8',
      selection: '#ffffff',
      text: '#ffffff',
      layers: layerSet([
        '#c80000',
        '#0000c8',
        '#00c800',
        '#c8c800',
        '#ffffff',
        '#c8c8c8',
        '#840084',
        '#5a005a',
        '#c8c800',
        '#848484',
        '#646464',
        '#9a9a9a',
        '#7a7a7a',
        '#00c8c8',
        '#c86400',
      ]),
    },
  },
  {
    id: 'high-contrast-dark',
    label: 'High Contrast Dark',
    kind: 'high-contrast',
    schematic: {
      background: '#000000',
      grid: '#5a5a5a',
      wire: '#00ffff',
      label: '#00ffff',
      symbol: '#ffffff',
      text: '#ffffff',
      pin: '#ffff00',
      junction: '#00ffff',
      selection: '#ffff00',
      error: '#ff5555',
      warning: '#ffaa00',
    },
    board: {
      background: '#000000',
      grid: '#5a5a5a',
      ratsnest: '#ffffff',
      selection: '#ffff00',
      text: '#ffffff',
      layers: layerSet([
        '#ff5555',
        '#5555ff',
        '#55ff55',
        '#ffff55',
        '#ffffff',
        '#dddddd',
        '#ff55ff',
        '#bb55bb',
        '#ffff00',
        '#bbbbbb',
        '#999999',
        '#cccccc',
        '#aaaaaa',
        '#00ffff',
        '#ffaa00',
      ]),
    },
  },
  {
    id: 'high-contrast-light',
    label: 'High Contrast Light',
    kind: 'high-contrast',
    schematic: {
      background: '#ffffff',
      grid: '#767676',
      wire: '#0000cc',
      label: '#0000cc',
      symbol: '#000000',
      text: '#000000',
      pin: '#cc0000',
      junction: '#0000cc',
      selection: '#cc6600',
      error: '#cc0000',
      warning: '#994d00',
    },
    board: {
      background: '#ffffff',
      grid: '#767676',
      ratsnest: '#000000',
      selection: '#cc6600',
      text: '#000000',
      layers: layerSet([
        '#cc0000',
        '#0000cc',
        '#007700',
        '#776600',
        '#000000',
        '#333333',
        '#770077',
        '#550055',
        '#776600',
        '#444444',
        '#666666',
        '#333333',
        '#555555',
        '#006666',
        '#994d00',
      ]),
    },
  },
  {
    id: 'colourblind-safe',
    label: 'Colour-blind Safe (Okabe–Ito)',
    kind: 'colourblind',
    schematic: {
      background: '#101216',
      grid: '#2a2e36',
      wire: '#56b4e9',
      label: '#56b4e9',
      symbol: '#f0e442',
      text: '#ffffff',
      pin: '#e69f00',
      junction: '#56b4e9',
      selection: '#f0e442',
      error: '#d55e00',
      warning: '#e69f00',
    },
    board: {
      background: '#101216',
      grid: '#262a32',
      ratsnest: '#56b4e9',
      selection: '#f0e442',
      text: '#ffffff',
      layers: layerSet([...COLOURBLIND_PALETTE.slice(0, 7), '#ffffff']),
    },
  },
];

export function themeById(id: string): PcbTheme {
  return PCB_THEMES.find((theme) => theme.id === id) ?? PCB_THEMES[0]!;
}

/** Assign palette colours to arbitrary layer names, stable by index. */
export function assignLayerColours(layers: string[], theme: PcbTheme): Record<string, string> {
  const fallback = Object.values(theme.board.layers);
  return Object.fromEntries(
    layers.map((layer, index) => [
      layer,
      theme.board.layers[layer] ?? fallback[index % fallback.length]!,
    ]),
  );
}

function channelLuminance(value: number): number {
  const srgb = value / 255;
  return srgb <= 0.03928 ? srgb / 12.92 : ((srgb + 0.055) / 1.055) ** 2.4;
}

export function relativeLuminance(hex: string): number {
  const match = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!match) return 0;
  const value = Number.parseInt(match[1]!, 16);
  const r = channelLuminance((value >> 16) & 0xff);
  const g = channelLuminance((value >> 8) & 0xff);
  const b = channelLuminance(value & 0xff);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/** WCAG 2.2 contrast ratio between two #rrggbb colours (1–21). */
export function contrastRatio(foreground: string, background: string): number {
  const a = relativeLuminance(foreground);
  const b = relativeLuminance(background);
  const [lighter, darker] = a >= b ? [a, b] : [b, a];
  return (lighter + 0.05) / (darker + 0.05);
}

export interface ThemeContrastEntry {
  surface: 'schematic' | 'board';
  role: string;
  colour: string;
  background: string;
  ratio: number;
  passesAa: boolean;
}

/** Contrast of every foreground role against its canvas background. */
export function themeContrastReport(theme: PcbTheme): ThemeContrastEntry[] {
  const entries: ThemeContrastEntry[] = [];
  for (const [role, colour] of Object.entries(theme.schematic)) {
    if (role === 'background' || role === 'grid') continue;
    const ratio = contrastRatio(colour, theme.schematic.background);
    entries.push({
      surface: 'schematic',
      role,
      colour,
      background: theme.schematic.background,
      ratio,
      passesAa: ratio >= 4.5,
    });
  }
  for (const role of ['ratsnest', 'selection', 'text'] as const) {
    const colour = theme.board[role];
    const ratio = contrastRatio(colour, theme.board.background);
    entries.push({
      surface: 'board',
      role,
      colour,
      background: theme.board.background,
      ratio,
      passesAa: ratio >= 4.5,
    });
  }
  return entries;
}

/* ------------------------------------------------------------------ */
/* Preferences                                                         */
/* ------------------------------------------------------------------ */

export type MeasurementUnit = 'mm' | 'mil' | 'inch';
export type CursorStyle = 'crosshair' | 'full-crosshair' | 'arrow' | 'dot';
export type WheelAction = 'zoom' | 'pan';
export type GridStyle = 'dots' | 'lines';

export interface PcbPreferences {
  keymapPreset: KeymapPreset;
  schematicTheme: string;
  boardTheme: string;
  /** Grid pitch per editor in mm. */
  gridMm: Record<string, number>;
  snapToGrid: boolean;
  snapToPins: boolean;
  /** Grid rendering: dots or lines (slice 42). */
  gridStyle: GridStyle;
  showGrid: boolean;
  showRulers: boolean;
  cursor: CursorStyle;
  /** Selection highlight width multiplier. */
  selectionWidth: number;
  /** Canvas text font family for schematic/board text. */
  textFont: string;
  /** UI/canvas font scaling, 0.8–1.6. */
  fontScale: number;
  wheelAction: WheelAction;
  pinchZoom: boolean;
  twoFingerPan: boolean;
  touchEnabled: boolean;
  /** Larger hit targets for touch/pen. */
  touchTargetScale: number;
  reducedMotion: 'system' | 'reduce' | 'full';
  announceSelection: boolean;
  announceMarkers: boolean;
  unit: MeasurementUnit;
  decimals: number;
}

export const DEFAULT_PCB_PREFERENCES: PcbPreferences = {
  keymapPreset: 'dockflow',
  schematicTheme: 'dockflow-dark',
  boardTheme: 'dockflow-dark',
  gridMm: { schematic: 1.27, pcb: 0.5, symbol: 1.27, footprint: 0.5 },
  snapToGrid: true,
  snapToPins: true,
  gridStyle: 'dots',
  showGrid: true,
  showRulers: true,
  cursor: 'crosshair',
  selectionWidth: 1,
  textFont: 'sans-serif',
  fontScale: 1,
  wheelAction: 'zoom',
  pinchZoom: true,
  twoFingerPan: true,
  touchEnabled: true,
  touchTargetScale: 1,
  reducedMotion: 'system',
  announceSelection: true,
  announceMarkers: true,
  unit: 'mm',
  decimals: 2,
};

const clamp = (value: unknown, min: number, max: number, fallback: number): number =>
  typeof value === 'number' && Number.isFinite(value)
    ? Math.min(max, Math.max(min, value))
    : fallback;

const pick = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;

/** Repair arbitrary persisted JSON into valid preferences. */
export function normalizePcbPreferences(input: unknown): PcbPreferences {
  const raw = (typeof input === 'object' && input !== null ? input : {}) as Record<string, unknown>;
  const gridRaw = (
    typeof raw.gridMm === 'object' && raw.gridMm !== null ? raw.gridMm : {}
  ) as Record<string, unknown>;
  const gridMm: Record<string, number> = {};
  for (const [editor, fallback] of Object.entries(DEFAULT_PCB_PREFERENCES.gridMm)) {
    gridMm[editor] = clamp(gridRaw[editor], 0.01, 25.4, fallback);
  }
  const themeIds = PCB_THEMES.map((theme) => theme.id);
  return {
    keymapPreset: pick(raw.keymapPreset, ['dockflow', 'kicad'], 'dockflow'),
    schematicTheme: pick(raw.schematicTheme, themeIds, 'dockflow-dark'),
    boardTheme: pick(raw.boardTheme, themeIds, 'dockflow-dark'),
    gridMm,
    snapToGrid: typeof raw.snapToGrid === 'boolean' ? raw.snapToGrid : true,
    snapToPins: typeof raw.snapToPins === 'boolean' ? raw.snapToPins : true,
    gridStyle: pick(raw.gridStyle, ['dots', 'lines'], 'dots'),
    showGrid: typeof raw.showGrid === 'boolean' ? raw.showGrid : true,
    showRulers: typeof raw.showRulers === 'boolean' ? raw.showRulers : true,
    cursor: pick(raw.cursor, ['crosshair', 'full-crosshair', 'arrow', 'dot'], 'crosshair'),
    selectionWidth: clamp(raw.selectionWidth, 0.5, 4, 1),
    textFont:
      typeof raw.textFont === 'string' && raw.textFont.length <= 80 && raw.textFont.trim() !== ''
        ? raw.textFont
        : 'sans-serif',
    fontScale: clamp(raw.fontScale, 0.8, 1.6, 1),
    wheelAction: pick(raw.wheelAction, ['zoom', 'pan'], 'zoom'),
    pinchZoom: typeof raw.pinchZoom === 'boolean' ? raw.pinchZoom : true,
    twoFingerPan: typeof raw.twoFingerPan === 'boolean' ? raw.twoFingerPan : true,
    touchEnabled: typeof raw.touchEnabled === 'boolean' ? raw.touchEnabled : true,
    touchTargetScale: clamp(raw.touchTargetScale, 1, 2.5, 1),
    reducedMotion: pick(raw.reducedMotion, ['system', 'reduce', 'full'], 'system'),
    announceSelection: typeof raw.announceSelection === 'boolean' ? raw.announceSelection : true,
    announceMarkers: typeof raw.announceMarkers === 'boolean' ? raw.announceMarkers : true,
    unit: pick(raw.unit, ['mm', 'mil', 'inch'], 'mm'),
    decimals: Math.round(clamp(raw.decimals, 0, 6, 2)),
  };
}

export function snapValue(value: number, gridMm: number, enabled: boolean): number {
  if (!enabled || gridMm <= 0) return value;
  return Math.round(value / gridMm) * gridMm;
}

/* ------------------------------------------------------------------ */
/* Locale measurement formatting                                       */
/* ------------------------------------------------------------------ */

const UNIT_FACTORS: Record<MeasurementUnit, number> = { mm: 1, mil: 1000 / 25.4, inch: 1 / 25.4 };

/**
 * Format a millimetre measurement in the chosen unit with the
 * account locale's number formatting (grouping + decimal separator).
 */
export function formatMeasurement(
  mm: number,
  unit: MeasurementUnit,
  locale: string,
  decimals = 2,
): string {
  if (!Number.isFinite(mm)) return '—';
  const value = mm * UNIT_FACTORS[unit];
  const formatted = new Intl.NumberFormat(locale, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  }).format(value);
  return `${formatted} ${unit}`;
}

/** Parse "1.27 mm" / "50 mil" / "0,1 inch" / bare mm into millimetres. */
export function parseMeasurement(text: string): number | null {
  const match = /^\s*(-?\d+(?:[.,]\d+)?)\s*(mm|mil|inch|in|")?\s*$/i.exec(text);
  if (!match) return null;
  const value = Number.parseFloat(match[1]!.replace(',', '.'));
  if (!Number.isFinite(value)) return null;
  const unit = (match[2] ?? 'mm').toLowerCase();
  if (unit === 'mil') return value / UNIT_FACTORS.mil;
  if (unit === 'inch' || unit === 'in' || unit === '"') return value / UNIT_FACTORS.inch;
  return value;
}

/* ------------------------------------------------------------------ */
/* Help + omnibar search                                               */
/* ------------------------------------------------------------------ */

export interface PcbHelpTopic {
  id: string;
  title: string;
  body: string;
  url: string;
}

export const PCB_HELP_TOPICS: PcbHelpTopic[] = [
  {
    id: 'schematic-editor',
    title: 'Schematic editor manual',
    body: 'Placing symbols, wiring, labels, buses, hierarchy, annotation and ERC.',
    url: 'https://docs.kicad.org/9.0/en/eeschema/eeschema.html',
  },
  {
    id: 'pcb-editor',
    title: 'PCB editor manual',
    body: 'Placement, interactive routing, zones, design rules, DRC and length tuning.',
    url: 'https://docs.kicad.org/9.0/en/pcbnew/pcbnew.html',
  },
  {
    id: 'getting-started',
    title: 'Getting started with KiCad',
    body: 'The schematic-to-board workflow, libraries, footprints and fabrication outputs.',
    url: 'https://docs.kicad.org/9.0/en/getting_started_in_kicad/getting_started_in_kicad.html',
  },
  {
    id: 'hotkeys',
    title: 'Hotkey reference',
    body: 'KiCad-default hotkeys: A add symbol, W wire, L label, X route, V via, B fill zones, F8 update PCB.',
    url: 'https://docs.kicad.org/9.0/en/eeschema/eeschema.html#hotkeys',
  },
];

const fold = (text: string): string => text.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

export interface PcbHelpResult {
  kind: 'command' | 'topic';
  id: string;
  title: string;
  detail: string;
  score: number;
}

/** Diacritics-insensitive search over commands and manual topics. */
export function searchPcbHelp(query: string, limit = 12): PcbHelpResult[] {
  const needle = fold(query.trim());
  if (needle === '') return [];
  const results: PcbHelpResult[] = [];
  for (const command of PCB_COMMANDS) {
    const haystack = fold(
      `${command.label} ${command.description} ${command.keywords.join(' ')} ${command.editor} ${command.kicadBinding}`,
    );
    if (!haystack.includes(needle)) continue;
    const score = fold(command.label).startsWith(needle)
      ? 3
      : fold(command.label).includes(needle)
        ? 2
        : 1;
    results.push({
      kind: 'command',
      id: command.id,
      title: command.label,
      detail: `${command.editor} · ${command.description}`,
      score,
    });
  }
  for (const topic of PCB_HELP_TOPICS) {
    if (!fold(`${topic.title} ${topic.body}`).includes(needle)) continue;
    results.push({ kind: 'topic', id: topic.id, title: topic.title, detail: topic.body, score: 1 });
  }
  return results
    .sort((a, b) => b.score - a.score || a.title.localeCompare(b.title))
    .slice(0, Math.max(1, limit));
}

export interface PcbOmnibarEntry {
  kind: 'symbol' | 'footprint' | 'net' | 'sheet' | 'command';
  id: string;
  label: string;
  description: string;
  group: string;
}

export interface PcbOmnibarIndex {
  symbols: Array<{ libId: string; description: string }>;
  footprints: Array<{ libId: string; description: string }>;
  nets: string[];
  sheets: string[];
}

/** Ranked omnibar entries across symbols, footprints, nets, sheets, commands. */
export function searchPcbOmnibar(
  index: PcbOmnibarIndex,
  query: string,
  limit = 18,
): PcbOmnibarEntry[] {
  const needle = fold(query.trim());
  const entries: Array<PcbOmnibarEntry & { score: number }> = [];
  const add = (entry: PcbOmnibarEntry) => {
    if (needle === '') {
      entries.push({ ...entry, score: 0 });
      return;
    }
    const label = fold(entry.label);
    if (!label.includes(needle) && !fold(entry.description).includes(needle)) return;
    entries.push({
      ...entry,
      score: label.startsWith(needle) ? 2 : label.includes(needle) ? 1 : 0,
    });
  };
  for (const symbol of index.symbols) {
    add({
      kind: 'symbol',
      id: `symbol:${symbol.libId}`,
      label: symbol.libId,
      description: symbol.description,
      group: 'Symbols',
    });
  }
  for (const footprint of index.footprints) {
    add({
      kind: 'footprint',
      id: `footprint:${footprint.libId}`,
      label: footprint.libId,
      description: footprint.description,
      group: 'Footprints',
    });
  }
  for (const net of index.nets) {
    add({ kind: 'net', id: `net:${net}`, label: net, description: 'Net', group: 'Nets' });
  }
  for (const sheet of index.sheets) {
    add({
      kind: 'sheet',
      id: `sheet:${sheet}`,
      label: sheet,
      description: 'Sheet',
      group: 'Sheets',
    });
  }
  for (const command of PCB_COMMANDS) {
    add({
      kind: 'command',
      id: `command:${command.id}`,
      label: command.label,
      description: `${command.editor} · ${command.description}`,
      group: 'Commands',
    });
  }
  return entries
    .sort((a, b) => b.score - a.score || a.label.localeCompare(b.label))
    .slice(0, Math.max(1, limit))
    .map(({ score: _score, ...entry }) => entry);
}

/* ------------------------------------------------------------------ */
/* Context-menu contributions                                          */
/* ------------------------------------------------------------------ */

export type PcbContextTargetType =
  | 'kicad-symbol'
  | 'kicad-wire'
  | 'kicad-label'
  | 'kicad-footprint'
  | 'kicad-pad'
  | 'kicad-track'
  | 'kicad-via'
  | 'kicad-zone'
  | 'kicad-net'
  | 'kicad-sheet'
  | 'kicad-canvas'
  | 'kicad-board-canvas';

export const PCB_CONTEXT_TARGETS: PcbContextTargetType[] = [
  'kicad-symbol',
  'kicad-wire',
  'kicad-label',
  'kicad-footprint',
  'kicad-pad',
  'kicad-track',
  'kicad-via',
  'kicad-zone',
  'kicad-net',
  'kicad-sheet',
  'kicad-canvas',
  'kicad-board-canvas',
];

/** Command ids offered for each right-click target type, in order. */
export function contextCommandIdsFor(target: string): string[] {
  switch (target) {
    case 'kicad-symbol':
      return [
        'kicad.schematic.editValue',
        'kicad.schematic.rotate',
        'kicad.schematic.mirrorX',
        'kicad.schematic.mirrorY',
        'kicad.schematic.duplicate',
        'kicad.schematic.copy',
        'kicad.schematic.cut',
        'kicad.schematic.delete',
      ];
    case 'kicad-wire':
    case 'kicad-label':
      return ['kicad.schematic.copy', 'kicad.schematic.cut', 'kicad.schematic.delete'];
    case 'kicad-footprint':
      return ['kicad.pcb.rotate', 'kicad.pcb.flip', 'kicad.pcb.delete'];
    case 'kicad-pad':
    case 'kicad-net':
      return ['kicad.pcb.route', 'kicad.pcb.via'];
    case 'kicad-track':
    case 'kicad-via':
    case 'kicad-zone':
      return ['kicad.pcb.delete', 'kicad.pcb.fillZones'];
    case 'kicad-sheet':
      return ['kicad.editor.schematic', 'kicad.annotate'];
    case 'kicad-canvas':
      return [
        'kicad.schematic.paste',
        'kicad.schematic.addSymbol',
        'kicad.schematic.wire',
        'kicad.schematic.label',
        'kicad.schematic.zoomFit',
        'kicad.editor.preferences',
      ];
    case 'kicad-board-canvas':
      return [
        'kicad.pcb.route',
        'kicad.pcb.via',
        'kicad.pcb.zone',
        'kicad.pcb.fillZones',
        'kicad.editor.preferences',
      ];
    default:
      return [];
  }
}

/* ------------------------------------------------------------------ */
/* Screen-reader announcements (EN/CS/SK)                              */
/* ------------------------------------------------------------------ */

export type AnnouncementLocale = 'en' | 'cs' | 'sk';

const ANNOUNCEMENT_TEMPLATES: Record<
  AnnouncementLocale,
  { selected: string; cleared: string; net: string; marker: string; clean: string }
> = {
  en: {
    selected: 'Selected {label} at {x}, {y}',
    cleared: 'Selection cleared',
    net: 'Net {name}, {count} connections',
    marker: '{severity}: {message}',
    clean: '{check} clean, no markers',
  },
  cs: {
    selected: 'Vybráno {label} na {x}, {y}',
    cleared: 'Výběr zrušen',
    net: 'Síť {name}, {count} připojení',
    marker: '{severity}: {message}',
    clean: '{check} v pořádku, žádné značky',
  },
  sk: {
    selected: 'Vybrané {label} na {x}, {y}',
    cleared: 'Výber zrušený',
    net: 'Sieť {name}, {count} pripojení',
    marker: '{severity}: {message}',
    clean: '{check} v poriadku, žiadne značky',
  },
};

const fillTemplate = (template: string, values: Record<string, string>): string =>
  template.replace(/\{(\w+)\}/g, (_match, key: string) => values[key] ?? '');

const announcementLocale = (locale: string): AnnouncementLocale =>
  locale.startsWith('cs') ? 'cs' : locale.startsWith('sk') ? 'sk' : 'en';

export function selectionAnnouncement(
  selection: { label: string; x: number; y: number } | null,
  locale: string,
  unit: MeasurementUnit = 'mm',
  decimals = 2,
): string {
  const templates = ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)];
  if (!selection) return templates.cleared;
  return fillTemplate(templates.selected, {
    label: selection.label,
    x: formatMeasurement(selection.x, unit, locale, decimals),
    y: formatMeasurement(selection.y, unit, locale, decimals),
  });
}

export function netAnnouncement(name: string, connections: number, locale: string): string {
  return fillTemplate(ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)].net, {
    name,
    count: new Intl.NumberFormat(locale).format(connections),
  });
}

export function markerAnnouncement(
  markers: Array<{ severity: string; message: string }>,
  check: string,
  locale: string,
): string {
  const templates = ANNOUNCEMENT_TEMPLATES[announcementLocale(locale)];
  if (markers.length === 0) return fillTemplate(templates.clean, { check });
  const first = markers[0]!;
  return fillTemplate(templates.marker, { severity: first.severity, message: first.message });
}

/* ------------------------------------------------------------------ */
/* Keyboard-only selection operations                                  */
/* ------------------------------------------------------------------ */

export interface PlaceableItem {
  uuid: string;
  x: number;
  y: number;
  angle: number;
  mirror?: 'x' | 'y' | undefined;
}

/** Move one item by a grid step (arrow-key nudge); others untouched. */
export function nudgeItem<T extends PlaceableItem>(
  items: T[],
  uuid: string,
  dx: number,
  dy: number,
): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, x: item.x + dx, y: item.y + dy } : item,
  );
}

export function rotateItem<T extends PlaceableItem>(items: T[], uuid: string, degrees = 90): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, angle: (item.angle + degrees) % 360 } : item,
  );
}

export function mirrorItem<T extends PlaceableItem>(
  items: T[],
  uuid: string,
  axis: 'x' | 'y',
): T[] {
  return items.map((item) =>
    item.uuid === uuid ? { ...item, mirror: item.mirror === axis ? undefined : axis } : item,
  );
}

/**
 * Next selection when cycling with Tab / Shift+Tab through placed
 * items in reading order (top-to-bottom, left-to-right).
 */
export function cycleSelection<T extends PlaceableItem>(
  items: T[],
  currentUuid: string | null,
  direction: 1 | -1 = 1,
): string | null {
  if (items.length === 0) return null;
  const ordered = [...items].sort((a, b) => a.y - b.y || a.x - b.x);
  const index = ordered.findIndex((item) => item.uuid === currentUuid);
  if (index === -1) return ordered[direction === 1 ? 0 : ordered.length - 1]!.uuid;
  return ordered[(index + direction + ordered.length) % ordered.length]!.uuid;
}

/**
 * Pin snap (settings-dead-b): nearest pin connection point within
 * `toleranceMm` of `point`, else null. Wired in KicadPanel.toSheet
 * behind `snapToPins` so wire/placement endpoints land exactly on
 * pins instead of only on the grid.
 */
export function nearestPinSnap(
  point: { x: number; y: number },
  pins: ReadonlyArray<{ x: number; y: number }>,
  toleranceMm: number,
): { x: number; y: number } | null {
  if (!(toleranceMm > 0)) return null;
  let best: { x: number; y: number } | null = null;
  let bestDistance = toleranceMm;
  for (const pin of pins) {
    const distance = Math.hypot(pin.x - point.x, pin.y - point.y);
    if (distance <= bestDistance) {
      best = pin;
      bestDistance = distance;
    }
  }
  return best ? { x: best.x, y: best.y } : null;
}

/** Reduced-motion preference resolved against the OS setting. */
export function resolvePcbReducedMotion(prefs: PcbPreferences, systemReduced: boolean): boolean {
  if (prefs.reducedMotion === 'reduce') return true;
  if (prefs.reducedMotion === 'full') return false;
  return systemReduced;
}

/** Minimum touch-target height (px) for panel tab buttons. */
export function pcbTouchTargetMinHeightPx(prefs: PcbPreferences): number {
  const scale = Math.min(2.5, Math.max(1, prefs.touchTargetScale || 1));
  return Math.round(28 * scale);
}

/* settings-dead-b2: symbol/footprint grid pitch wired. */

/** Grid line positions (mm) covering [min,max] at the editor pitch. */
export function pcbGridPositions(
  prefs: PcbPreferences,
  editor: 'symbol' | 'footprint',
  min: number,
  max: number,
): number[] {
  if (!prefs.showGrid) return [];
  const pitch = prefs.gridMm[editor];
  if (!(pitch > 0) || !(max > min)) return [];
  const out: number[] = [];
  for (let v = Math.ceil(min / pitch) * pitch; v <= max && out.length < 400; v += pitch) {
    out.push(Math.round(v * 1e6) / 1e6);
  }
  return out;
}
