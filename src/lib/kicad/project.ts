/**
 * KiCad project files (parity §1): `.kicad_pro` + `.kicad_prl` JSON,
 * text/path variables, project tree classification, archive manifest.
 * Unknown keys are preserved verbatim so a Dockflow round-trip never
 * drops settings written by KiCad itself.
 */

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

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function section(raw: Record<string, unknown>, key: string): Record<string, unknown> {
  const value = raw[key];
  if (isRecord(value)) return value;
  const created: Record<string, unknown> = {};
  raw[key] = created;
  return created;
}

/** KiCad 9-shaped default project document. */
export function defaultProject(name: string): KicadProject {
  const clean = name.trim().replace(/[^\w.-]+/g, '_') || 'untitled';
  return {
    name: clean,
    raw: {
      board: {
        design_settings: {
          defaults: {},
          diff_pair_dimensions: [],
          drc_exclusions: [],
          meta: { version: 2 },
          rule_severities: {},
          rules: [],
          track_widths: [],
          via_dimensions: [],
        },
        layer_presets: [],
        viewports: [],
      },
      boards: [],
      cvpcb: { equivalence_files: [] },
      erc: { erc_exclusions: [], meta: { version: 0 }, pin_map: [], rule_severities: {} },
      libraries: { pinned_footprint_libs: [], pinned_symbol_libs: [] },
      meta: { filename: `${clean}.kicad_pro`, version: 3 },
      net_settings: {
        classes: [
          {
            bus_width: 12,
            clearance: 0.2,
            diff_pair_gap: 0.25,
            diff_pair_via_gap: 0.25,
            diff_pair_width: 0.2,
            line_style: 0,
            microvia_diameter: 0.3,
            microvia_drill: 0.1,
            name: 'Default',
            pcb_color: 'rgba(0, 0, 0, 0.000)',
            priority: 2147483647,
            schematic_color: 'rgba(0, 0, 0, 0.000)',
            track_width: 0.25,
            via_diameter: 0.6,
            via_drill: 0.3,
            wire_width: 6,
          },
        ],
        meta: { version: 4 },
        net_colors: null,
        netclass_assignments: null,
        netclass_patterns: [],
      },
      pcbnew: { last_paths: {}, page_layout_descr_file: '' },
      schematic: {
        annotate_start_num: 0,
        drawing: {
          default_line_thickness: 6,
          default_text_size: 1.27,
          field_names: [],
          intersheets_ref_own_page: false,
          intersheets_ref_prefix: '',
          intersheets_ref_short: false,
          intersheets_ref_show: false,
          intersheets_ref_suffix: '',
          junction_size_choice: 3,
          label_size_ratio: 0.375,
          legacy_lib_dir: '',
          legacy_lib_list: [],
          pin_symbol_size: 0.635,
          text_offset_ratio: 0.08,
        },
        legacy_lib_dir: '',
        legacy_lib_list: [],
        meta: { version: 1 },
        net_format_name: '',
        page_layout_descr_file: '',
        plot_directory: '',
        spice_adjust_passive_vals: false,
        spice_external_command: 'spice "%I"',
        subpart_first_id: 65,
        subpart_id_separator: 0,
      },
      sheets: [],
      text_variables: {},
    },
  };
}

export function parseProject(text: string, fallbackName = 'untitled'): KicadProject {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Invalid .kicad_pro: expected a JSON object');
  const meta = isRecord(parsed.meta) ? parsed.meta : {};
  const filename = typeof meta.filename === 'string' ? meta.filename : `${fallbackName}.kicad_pro`;
  return { name: filename.replace(/\.kicad_pro$/i, ''), raw: parsed };
}

export function serializeProject(project: KicadProject): string {
  const meta = section(project.raw, 'meta');
  meta.filename = `${project.name}.kicad_pro`;
  if (typeof meta.version !== 'number') meta.version = 3;
  return `${JSON.stringify(project.raw, null, 2)}\n`;
}

export function textVariables(project: KicadProject): Record<string, string> {
  const vars = section(project.raw, 'text_variables');
  const out: Record<string, string> = {};
  for (const [key, value] of Object.entries(vars)) {
    if (typeof value === 'string') out[key] = value;
  }
  return out;
}

export function setTextVariable(project: KicadProject, name: string, value: string): KicadProject {
  section(project.raw, 'text_variables')[name] = value;
  return project;
}

/** Substitute `${VAR}` text variables; unknown names stay literal. */
export function substituteTextVariables(text: string, vars: Record<string, string>): string {
  return text.replace(/\$\{([^}]+)\}/g, (whole, name: string) => vars[name] ?? whole);
}

/**
 * Expand path variables in KiCad syntax: `${KICAD9_3DMODEL_DIR}/x`,
 * `${KIPRJMOD}` (project dir), plus caller-supplied environment.
 */
export function expandPathVariables(
  path: string,
  vars: Record<string, string>,
  projectDir = '',
): string {
  return path.replace(/\$\{([^}]+)\}/g, (whole, name: string) => {
    if (name === 'KIPRJMOD') return projectDir;
    return vars[name] ?? whole;
  });
}

export interface ProjectLocalSettings {
  raw: Record<string, unknown>;
}

export function defaultProjectLocal(): ProjectLocalSettings {
  return {
    raw: {
      board: {
        active_layer: 0,
        active_netclass: 'Default',
        auto_track_width: false,
        hidden_layers: [],
        hidden_nets: [],
        net_color_mode: 1,
        opacity: {},
        selection_filter: {},
      },
      meta: { version: 3 },
      project: { files: [] },
      schematic: { annotate_dlg: {}, legacy_lib_dir: '', legacy_lib_list: [] },
    },
  };
}

export function parseProjectLocal(text: string): ProjectLocalSettings {
  const parsed: unknown = JSON.parse(text);
  if (!isRecord(parsed)) throw new Error('Invalid .kicad_prl: expected a JSON object');
  return { raw: parsed };
}

export function serializeProjectLocal(local: ProjectLocalSettings): string {
  return `${JSON.stringify(local.raw, null, 2)}\n`;
}

const KIND_BY_EXT: Array<[RegExp, ProjectFileEntry['kind']]> = [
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

export function classifyProjectFile(path: string): ProjectFileEntry {
  for (const [pattern, kind] of KIND_BY_EXT) {
    if (pattern.test(path)) return { path, kind };
  }
  return { path, kind: 'other' };
}

export function projectTree(paths: string[]): ProjectFileEntry[] {
  const order: ProjectFileEntry['kind'][] = [
    'project',
    'schematic',
    'board',
    'symbol-library',
    'footprint',
    'design-rules',
    'worksheet',
    'project-local',
    'output',
    'notes',
    'other',
  ];
  return paths
    .map(classifyProjectFile)
    .sort((a, b) => order.indexOf(a.kind) - order.indexOf(b.kind) || a.path.localeCompare(b.path));
}

/** Files a new project starts with: pro + prl + empty sch/pcb placeholders filled by caller. */
export function newProjectFiles(name: string): Array<{ path: string; text: string }> {
  const project = defaultProject(name);
  return [
    { path: `${project.name}.kicad_pro`, text: serializeProject(project) },
    { path: `${project.name}.kicad_prl`, text: serializeProjectLocal(defaultProjectLocal()) },
  ];
}

/** Archive manifest: which files belong in a project zip, with sizes. */
export function archiveManifest(
  files: Array<{ path: string; text: string }>,
): Array<{ path: string; kind: ProjectFileEntry['kind']; bytes: number }> {
  return projectTree(files.map((f) => f.path)).map((entry) => ({
    ...entry,
    bytes: new TextEncoder().encode(files.find((f) => f.path === entry.path)?.text ?? '').length,
  }));
}
