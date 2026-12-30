export type KicadFileKind =
  | 'schematic'
  | 'board'
  | 'project'
  | 'symbol-library'
  | 'footprint'
  | 'design-rules'
  | 'worksheet'
  | 'unknown';

export interface KicadFileInfo {
  kind: KicadFileKind;
  root: string | null;
  version: number | null;
  generator: string | null;
  generatorVersion: string | null;
  /** KiCad major version the file version stamp belongs to, when known. */
  kicadMajor: number | null;
}

export const KIND_BY_EXTENSION: Record<string, KicadFileKind> = {
  '.kicad_sch': 'schematic',
  '.kicad_pcb': 'board',
  '.kicad_pro': 'project',
  '.kicad_sym': 'symbol-library',
  '.kicad_mod': 'footprint',
  '.kicad_dru': 'design-rules',
  '.kicad_wks': 'worksheet',
};

export const KIND_BY_ROOT: Record<string, KicadFileKind> = {
  kicad_sch: 'schematic',
  kicad_pcb: 'board',
  kicad_symbol_lib: 'symbol-library',
  footprint: 'footprint',
  page_layout: 'worksheet',
};

/** Current file-format version stamps Dockflow writes (KiCad 9). */
export const CURRENT_VERSIONS: Partial<Record<KicadFileKind, number>> = {
  schematic: 20231120,
  board: 20240108,
  'symbol-library': 20231120,
};

/** Version stamp → KiCad major release that introduced it (subset). */
export const VERSION_MAJORS: Array<[number, number]> = [
  [20240108, 9],
  [20231120, 8],
  [20230121, 8],
  [20221018, 7],
  [20220117, 7],
  [20210606, 6],
];

export interface UpgradeReport {
  info: KicadFileInfo;
  needsUpgrade: boolean;
  notes: string[];
}

export interface SemanticDiff {
  identical: boolean;
  added: string[];
  removed: string[];
  changed: Array<{ key: string; before: string; after: string }>;
}

export interface RoundTripReport {
  name: string;
  info: KicadFileInfo;
  ok: boolean;
  /** Semantic inventory before/after (symbols, wires, footprints, …). */
  before: Record<string, number>;
  after: Record<string, number>;
  /** Inventory keys whose count changed. */
  inventoryChanges: string[];
  uuidsStable: boolean;
  unknownNodesPreserved: boolean;
  /** Every coordinate is an exact nanometre integer (mm × 1e6). */
  nanometrePrecision: boolean;
  diacriticsPreserved: boolean;
  upgrade: UpgradeReport;
  output: string;
  errors: string[];
}

export const UUID_RE = /[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi;

export const DIACRITICS_RE = /[À-žĀ-ſ]/g;

export interface GoldenComparison {
  name: string;
  match: boolean;
  expectedHash: string;
  actualHash: string;
  firstDifferenceLine: number | null;
}

export interface KicadFixture {
  name: string;
  text: string;
  /** Named verification for the parity box this fixture evidences. */
  verifies: string;
}

export const SCH_FIXTURE = `(kicad_sch
  (version 20231120) (generator "eeschema") (generator_version "8.0")
  (uuid "11111111-1111-4111-8111-111111111111") (paper "A4")
  (lib_symbols
    (symbol "Device:R" (pin_names (offset 0)) (exclude_from_sim no) (in_bom yes) (on_board yes)
      (property "Reference" "R" (at 2.032 0 90) (effects (font (size 1.27 1.27))))
      (property "Value" "R" (at 0 0 90) (effects (font (size 1.27 1.27))))
      (property "Footprint" "" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
      (property "Datasheet" "~" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
      (symbol "R_1_1"
        (pin passive line (at 0 3.81 270) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27)))))
        (pin passive line (at 0 -3.81 90) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27))))))))
  (symbol (lib_id "Device:R") (at 50.8 50.8 0) (unit 1) (exclude_from_sim no) (in_bom yes) (on_board yes) (dnp no)
    (uuid "22222222-2222-4222-8222-222222222222")
    (property "Reference" "R1" (at 53.34 48.26 0) (effects (font (size 1.27 1.27))))
    (property "Value" "10k-čau" (at 53.34 53.34 0) (effects (font (size 1.27 1.27))))
    (property "Footprint" "Resistor_SMD:R_0603_1608Metric" (at 50.8 50.8 0) (effects (font (size 1.27 1.27)) hide))
    (property "Datasheet" "~" (at 50.8 50.8 0) (effects (font (size 1.27 1.27)) hide)))
  (wire (pts (xy 50.8 46.99) (xy 50.8 40.64)) (stroke (width 0) (type default)) (uuid "33333333-3333-4333-8333-333333333333"))
  (label "NET_Ž" (at 50.8 40.64 0) (effects (font (size 1.27 1.27)) (justify left bottom)) (uuid "44444444-4444-4444-8444-444444444444"))
  (junction (at 50.8 46.99) (diameter 0) (color 0 0 0 0) (uuid "55555555-5555-4555-8555-555555555555"))
  (sheet (at 100 50) (size 30 20) (fields_autoplaced yes) (stroke (width 0.1524) (type solid)) (fill (color 0 0 0 0.0000))
    (uuid "66666666-6666-4666-8666-666666666666")
    (property "Sheetname" "Child" (at 100 49 0) (effects (font (size 1.27 1.27)) (justify left bottom)))
    (property "Sheetfile" "child.kicad_sch" (at 100 71 0) (effects (font (size 1.27 1.27)) (justify left top))))
  (sheet_instances (path "/" (page "1")))
  (embedded_fonts no))
`;

export const PCB_FIXTURE = `(kicad_pcb
  (version 20240108) (generator "pcbnew") (generator_version "9.0")
  (general (thickness 1.6) (legacy_teardrops no))
  (paper "A4")
  (layers (0 "F.Cu" signal) (2 "B.Cu" signal) (5 "F.SilkS" user "F.Silkscreen") (25 "Edge.Cuts" user))
  (setup (pad_to_mask_clearance 0)
    (stackup (layer "F.SilkS" (type "Top Silk Screen")) (layer "F.Cu" (type "copper") (thickness 0.035)) (layer "dielectric 1" (type "core") (thickness 1.51) (material "FR4") (epsilon_r 4.5)) (layer "B.Cu" (type "copper") (thickness 0.035))))
  (net 0 "") (net 1 "NET_Ž") (net 2 "GND")
  (footprint "Resistor_SMD:R_0603_1608Metric" (layer "F.Cu") (uuid "77777777-7777-4777-8777-777777777777") (at 100 100)
    (property "Reference" "R1" (at 0 -1.43 0) (layer "F.SilkS") (uuid "88888888-8888-4888-8888-888888888888") (effects (font (size 1 1) (thickness 0.15))))
    (property "Value" "10k" (at 0 1.43 0) (layer "F.Fab") (uuid "99999999-9999-4999-8999-999999999999") (effects (font (size 1 1) (thickness 0.15))))
    (pad "1" smd roundrect (at -0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25) (net 1 "NET_Ž") (uuid "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"))
    (pad "2" smd roundrect (at 0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25) (net 2 "GND") (uuid "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")))
  (segment (start 99.175 100) (end 95 100) (width 0.25) (layer "F.Cu") (net 1) (uuid "cccccccc-cccc-4ccc-8ccc-cccccccccccc"))
  (via (at 95 100) (size 0.6) (drill 0.3) (layers "F.Cu" "B.Cu") (net 1) (uuid "dddddddd-dddd-4ddd-8ddd-dddddddddddd"))
  (zone (net 2) (net_name "GND") (layer "B.Cu") (uuid "eeeeeeee-eeee-4eee-8eee-eeeeeeeeeeee") (hatch edge 0.5)
    (connect_pads (clearance 0.5)) (min_thickness 0.25) (filled_areas_thickness no)
    (polygon (pts (xy 90 90) (xy 110 90) (xy 110 110) (xy 90 110))))
  (gr_rect (start 90 90) (end 110 110) (stroke (width 0.1) (type default)) (fill none) (layer "Edge.Cuts") (uuid "ffffffff-ffff-4fff-8fff-ffffffffffff"))
  (gr_text "Žluťoučký" (at 100 88 0) (layer "F.SilkS") (uuid "12121212-1212-4121-8121-121212121212") (effects (font (size 1 1) (thickness 0.15))))
  (embedded_fonts no))
`;

export const KICAD_FIXTURES: KicadFixture[] = [
  {
    name: 'fixture.kicad_sch',
    text: SCH_FIXTURE,
    verifies: '§14 schematic round-trip (embedded symbols, sheet, fields, diacritics)',
  },
  {
    name: 'fixture.kicad_pcb',
    text: PCB_FIXTURE,
    verifies: '§14 board round-trip (footprints, tracks, vias, zones, graphics, stackup)',
  },
  {
    name: 'fixture.kicad_pro',
    text: JSON.stringify(
      {
        board: { design_settings: { drc_exclusions: ['clearance|1|2'], meta: { version: 2 } } },
        erc: { erc_exclusions: ['pin_not_connected|R1|1'], meta: { version: 0 } },
        libraries: { pinned_symbol_libs: ['Device'], pinned_footprint_libs: ['Resistor_SMD'] },
        meta: { filename: 'fixture.kicad_pro', version: 3 },
        net_settings: {
          classes: [
            { name: 'Default', clearance: 0.2 },
            { name: 'Power', clearance: 0.4 },
          ],
          meta: { version: 4 },
        },
        text_variables: { TITLE: 'Žluťoučký projekt', REV: 'A' },
        dockflow_unknown_key: { keep: true },
      },
      null,
      2,
    ),
    verifies: '§14 project round-trip (settings, variables, exclusions, unknown keys)',
  },
  {
    name: 'fixture.kicad_sym',
    text: `(kicad_symbol_lib (version 20231120) (generator "kicad_symbol_editor") (generator_version "8.0")
  (symbol "R" (pin_names (offset 0)) (exclude_from_sim no) (in_bom yes) (on_board yes)
    (property "Reference" "R" (at 2.032 0 90) (effects (font (size 1.27 1.27))))
    (property "Value" "R" (at 0 0 90) (effects (font (size 1.27 1.27))))
    (property "Footprint" "" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
    (property "Datasheet" "~" (at 0 0 0) (effects (font (size 1.27 1.27)) hide))
    (symbol "R_1_1"
      (pin passive line (at 0 3.81 270) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "1" (effects (font (size 1.27 1.27)))))
      (pin passive line (at 0 -3.81 90) (length 1.27) (name "~" (effects (font (size 1.27 1.27)))) (number "2" (effects (font (size 1.27 1.27))))))))\n`,
    verifies: '§14 symbol library round-trip',
  },
  {
    name: 'R_0603.kicad_mod',
    text: `(footprint "R_0603_1608Metric" (version 20240108) (generator "pcbnew") (layer "F.Cu")
  (descr "Resistor SMD 0603") (tags "resistor")
  (property "Reference" "REF**" (at 0 -1.43 0) (layer "F.SilkS") (effects (font (size 1 1) (thickness 0.15))))
  (property "Value" "R_0603_1608Metric" (at 0 1.43 0) (layer "F.Fab") (effects (font (size 1 1) (thickness 0.15))))
  (attr smd)
  (fp_line (start -0.8 -0.5) (end 0.8 -0.5) (stroke (width 0.12) (type default)) (layer "F.SilkS"))
  (pad "1" smd roundrect (at -0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25))
  (pad "2" smd roundrect (at 0.825 0) (size 0.8 0.95) (layers "F.Cu" "F.Paste" "F.Mask") (roundrect_rratio 0.25))
  (model "\${KICAD9_3DMODEL_DIR}/Resistor_SMD.3dshapes/R_0603_1608Metric.step" (offset (xyz 0 0 0)) (scale (xyz 1 1 1)) (rotate (xyz 0 0 0))))\n`,
    verifies: '§14 footprint round-trip (pads, graphics, 3D model)',
  },
  {
    name: 'fixture.kicad_dru',
    text: `(version 1)\n(rule "Power clearance" (condition "A.NetClass == 'Power'") (constraint clearance (min 0.4mm)))\n(rule "Via size" (constraint via_diameter (min 0.5mm) (opt 0.6mm) (max 0.8mm)))\n`,
    verifies: '§14 design-rules round-trip',
  },
  {
    name: 'fixture.kicad_wks',
    text: `(page_layout (setup (textsize 1.5 1.5) (linewidth 0.15) (textlinewidth 0.15) (left_margin 10) (right_margin 10) (top_margin 10) (bottom_margin 10))
  (rect (name "") (start 0 0) (end 0 0) (comment "border"))
  (tbtext "Žluťoučký" (name "") (pos 100 10) (font (size 1.5 1.5)) (justify left) (comment "title")))\n`,
    verifies: '§14 worksheet round-trip',
  },
];

export interface VerificationCheck {
  id: string;
  label: string;
  pass: boolean;
  detail: string;
}

export interface VerificationReport {
  checks: VerificationCheck[];
  passed: number;
  failed: number;
  roundTrips: Array<Omit<RoundTripReport, 'output'>>;
  golden: GoldenComparison[];
}
