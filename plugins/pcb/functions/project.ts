export interface KicadProject {
  name: string;
  /** Full parsed JSON; typed views below read/write into it. */
  raw: Record<string, unknown>;
}

export interface ProjectFileEntry {
  path: string;
  kind:
    | 'project'
    | 'project-local'
    | 'schematic'
    | 'board'
    | 'symbol-library'
    | 'footprint'
    | 'design-rules'
    | 'worksheet'
    | 'output'
    | 'notes'
    | 'other';
}

export interface ProjectLocalSettings {
  raw: Record<string, unknown>;
}

export const KIND_BY_EXT: Array<[RegExp, ProjectFileEntry['kind']]> = [
  [/\.kicad_pro$/i, 'project'],
  [/\.kicad_prl$/i, 'project-local'],
  [/\.kicad_sch$/i, 'schematic'],
  [/\.kicad_pcb$/i, 'board'],
  [/\.kicad_sym$/i, 'symbol-library'],
  [/\.kicad_mod$/i, 'footprint'],
  [/\.kicad_dru$/i, 'design-rules'],
  [/\.kicad_wks$/i, 'worksheet'],
  [/\.(gbr|ger|drl|xln|pos|csv|gbrjob)$/i, 'output'],
  [/(^|\/)(readme|notes)(\.|$)/i, 'notes'],
];
