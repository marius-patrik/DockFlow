import type { Board } from './board';

export interface PluginCommand {
  name: string;
  description: string;
  /** Python entry file inside the package, e.g. `main.py`. */
  entry: string;
  /** ActionPlugin class name, when declared/discovered. */
  className?: string | undefined;
  showToolbarButton: boolean;
}

export interface PluginPackage {
  identifier: string;
  name: string;
  description: string;
  type: 'plugin';
  author: string;
  licence: string;
  version: string;
  kicadVersion: string;
  commands: PluginCommand[];
  /** Directory the package was discovered in (`project`/`account`). */
  scope: 'project' | 'account';
  /** Package root path within its scope directory. */
  root: string;
}

export interface PluginParseResult {
  plugin: PluginPackage | null;
  problems: string[];
}

export const IDENTIFIER_RE = /^[a-z0-9][a-z0-9._-]*$/i;

export interface PluginFile {
  /** Path relative to the scope directory, `/`-separated. */
  path: string;
  content: string;
}

export interface DiscoveredPlugin extends PluginPackage {
  /** Python sources by package-relative path. */
  sources: Record<string, string>;
}

export interface DiscoveryResult {
  plugins: DiscoveredPlugin[];
  problems: string[];
}

export const FORBIDDEN_PATTERNS: Array<{ pattern: RegExp; reason: string }> = [
  {
    pattern: /\bimport\s+(os|sys|subprocess|socket|ctypes|shutil|pathlib)\b/,
    reason: 'host module import',
  },
  {
    pattern: /\bfrom\s+(os|sys|subprocess|socket|ctypes|shutil|pathlib)\b/,
    reason: 'host module import',
  },
  {
    pattern: /\b(open|__import__|eval|exec|compile|input)\s*\(/,
    reason: 'dynamic execution / file access',
  },
  {
    pattern: /\b(os\.system|subprocess\.|socket\.|urllib|requests\.|http\.client)\b/,
    reason: 'process / network access',
  },
  { pattern: /__\w+__/, reason: 'dunder access' },
];

export interface SafetyFinding {
  line: number;
  reason: string;
  text: string;
}

export type ScriptMutation =
  | { kind: 'moveFootprint'; reference: string; x: number; y: number }
  | { kind: 'rotateFootprint'; reference: string; angle: number }
  | { kind: 'flipFootprint'; reference: string; layer: string }
  | { kind: 'setReference'; reference: string; next: string }
  | { kind: 'setValue'; reference: string; value: string }
  | { kind: 'setLocked'; reference: string; locked: boolean }
  | { kind: 'deleteFootprint'; reference: string }
  | {
      kind: 'addTrack';
      start: [number, number];
      end: [number, number];
      width: number;
      layer: string;
      net: string;
    }
  | {
      kind: 'addVia';
      at: [number, number];
      size: number;
      drill: number;
      net: string;
    }
  | { kind: 'deleteTrack'; index: number }
  | {
      kind: 'setDesignRule';
      field: 'clearance' | 'trackWidth' | 'viaSize' | 'viaDrill';
      value: number;
    };

export interface MutationResult {
  board: Board;
  applied: number;
  warnings: string[];
}

export interface ExampleScript {
  id: string;
  title: string;
  description: string;
  source: string;
}

export const EXAMPLE_SCRIPTS: ExampleScript[] = [
  {
    id: 'list-footprints',
    title: 'List footprints',
    description: 'Print every footprint with position and layer.',
    source: `import pcbnew

board = pcbnew.GetBoard()
for fp in board.GetFootprints():
    pos = fp.GetPosition()
    print(fp.GetReference(), fp.GetValue(),
          round(pcbnew.ToMM(pos.x), 2), round(pcbnew.ToMM(pos.y), 2),
          fp.GetLayer())
print(len(board.GetFootprints()), "footprints")`,
  },
  {
    id: 'grid-placement',
    title: 'Grid placement',
    description: 'Arrange all footprints on a 10 mm grid.',
    source: `import pcbnew

board = pcbnew.GetBoard()
fps = sorted(board.GetFootprints(), key=lambda f: f.GetReference())
for i, fp in enumerate(fps):
    if fp.IsLocked():
        continue
    x = 20 + (i % 8) * 10
    y = 20 + (i // 8) * 10
    fp.SetPosition(pcbnew.VECTOR2I(pcbnew.FromMM(x), pcbnew.FromMM(y)))
print("placed", len(fps), "footprints")`,
  },
  {
    id: 'checks-report',
    title: 'ERC/DRC report',
    description: 'Summarise the current ERC and DRC markers.',
    source: `import dockflow

for label, markers in (("ERC", dockflow.erc), ("DRC", dockflow.drc)):
    errors = [m for m in markers if m.get("severity") == "error"]
    print(label, len(markers), "markers,", len(errors), "errors")
    for marker in errors[:10]:
        print(" ", marker.get("message", marker))`,
  },
  {
    id: 'net-report',
    title: 'Net report',
    description: 'Pads and track length per net.',
    source: `import math
import pcbnew

board = pcbnew.GetBoard()
for net in board.GetNets():
    name = net.GetNetname()
    pads = sum(1 for fp in board.GetFootprints()
               for pad in fp.Pads() if pad.GetNetname() == name)
    length = 0.0
    for track in board.GetTracks():
        if track.GetNetname() == name:
            s, e = track.GetStart(), track.GetEnd()
            length += math.hypot(pcbnew.ToMM(e.x - s.x),
                                 pcbnew.ToMM(e.y - s.y))
    print(name or "(no net)", pads, "pads", round(length, 1), "mm")`,
  },
  {
    id: 'design-rules',
    title: 'Tighten design rules',
    description: 'Set clearance/track/via defaults from a script.',
    source: `import pcbnew

settings = pcbnew.GetBoard().GetDesignSettings()
print("clearance was", settings.clearance, "mm")
settings.clearance = 0.2
settings.trackWidth = 0.25
settings.viaSize = 0.8
settings.viaDrill = 0.4
print("design rules updated")`,
  },
  {
    id: 'action-plugin',
    title: 'Action plugin template',
    description: 'A registerable toolbar command that nudges R1.',
    source: `import pcbnew


class NudgeR1(pcbnew.ActionPlugin):
    def defaults(self):
        self.name = "Nudge R1 right"
        self.description = "Move R1 1 mm to the right"
        self.show_toolbar_button = True

    def Run(self):
        board = pcbnew.GetBoard()
        for fp in board.GetFootprints():
            if fp.GetReference() == "R1":
                pos = fp.GetPosition()
                fp.SetPosition(pcbnew.VECTOR2I(
                    pos.x + pcbnew.FromMM(1), pos.y))
                print("R1 nudged")


NudgeR1().register()`,
  },
];

export const PCBNEW_API_SURFACE: Array<{ name: string; detail: string }> = [
  { name: 'pcbnew.GetBoard()', detail: 'the open board object' },
  { name: 'pcbnew.FromMM(mm) / ToMM(iu)', detail: 'millimetres ⇄ internal units (nm)' },
  { name: 'pcbnew.VECTOR2I(x, y)', detail: 'integer position in internal units' },
  { name: 'board.GetFootprints()', detail: 'all footprint instances' },
  { name: 'board.GetTracks() / GetVias() / Zones()', detail: 'copper items' },
  { name: 'board.GetNets() / FindNet(name)', detail: 'net objects with GetNetname()/GetNetCode()' },
  {
    name: 'board.GetDesignSettings()',
    detail: 'clearance, trackWidth, viaSize, viaDrill (mm, writable)',
  },
  {
    name: 'board.Add(track|via) / Remove(item)',
    detail: 'create/delete copper via pcbnew.PCB_TRACK / PCB_VIA',
  },
  { name: 'fp.GetReference/SetReference, GetValue/SetValue', detail: 'footprint fields' },
  {
    name: 'fp.GetPosition/SetPosition, GetOrientationDegrees/SetOrientationDegrees',
    detail: 'placement',
  },
  {
    name: 'fp.Flip(pos, flipLeftRight), GetLayer/SetLayer, IsLocked/SetLocked',
    detail: 'side + lock',
  },
  { name: 'fp.Pads()', detail: 'pads: GetNumber, GetNetname, GetPosition, GetSize' },
  {
    name: 'track.GetStart/GetEnd/SetStart/SetEnd, GetWidth/SetWidth, GetLayer/SetLayer, SetNetname',
    detail: 'track editing',
  },
  { name: 'pcbnew.ActionPlugin', detail: 'subclass with defaults()/Run(), then .register()' },
  { name: 'dockflow.board / dockflow.schematic', detail: 'plain dicts of the open documents' },
  { name: 'dockflow.erc / dockflow.drc', detail: 'current check markers as dicts' },
  { name: 'dockflow.log(message)', detail: 'write to the scripting console output' },
];

export interface CliCommandSpec {
  /** e.g. `pcb export gerbers` */
  path: string;
  usage: string;
  description: string;
  needs: 'board' | 'schematic' | 'both' | 'none';
}

export const CLI_COMMANDS: CliCommandSpec[] = [
  {
    path: 'version',
    usage: 'version',
    description: 'Print the Dockflow KiCad CLI version',
    needs: 'none',
  },
  {
    path: 'sch erc',
    usage: 'sch erc [--format text|json] [--exit-code-violations]',
    description: 'Run ERC; exit 1 on errors (or any violation with the flag)',
    needs: 'schematic',
  },
  {
    path: 'pcb drc',
    usage: 'pcb drc [--format text|json] [--exit-code-violations]',
    description: 'Run DRC; exit 1 on errors (or any violation with the flag)',
    needs: 'board',
  },
  {
    path: 'pcb export gerbers',
    usage: 'pcb export gerbers [--output <dir>]',
    description: 'Plot Gerber layers + job file',
    needs: 'board',
  },
  {
    path: 'pcb export drill',
    usage: 'pcb export drill [--output <dir>]',
    description: 'Excellon drill files',
    needs: 'board',
  },
  {
    path: 'pcb export pos',
    usage: 'pcb export pos [--output <dir>]',
    description: 'Pick-and-place position file',
    needs: 'board',
  },
  {
    path: 'pcb export pdf',
    usage: 'pcb export pdf [--output <dir>]',
    description: 'Fabrication drawing PDF',
    needs: 'board',
  },
  {
    path: 'pcb export step',
    usage: 'pcb export step [--output <dir>]',
    description: 'STEP AP214 board model',
    needs: 'board',
  },
  {
    path: 'pcb export svg',
    usage: 'pcb export svg [--output <dir>]',
    description: 'Board SVG documentation plot',
    needs: 'board',
  },
  {
    path: 'sch export bom',
    usage: 'sch export bom [--output <dir>]',
    description: 'Bill of materials CSV',
    needs: 'schematic',
  },
  {
    path: 'sch export netlist',
    usage: 'sch export netlist [--format kicad|cadstar|orcadpcb2|pads|spice]',
    description: 'Netlist export',
    needs: 'schematic',
  },
  {
    path: 'sch export svg',
    usage: 'sch export svg [--output <dir>]',
    description: 'Schematic SVG documentation plot',
    needs: 'schematic',
  },
  {
    path: 'sch upgrade',
    usage: 'sch upgrade',
    description: 'Re-emit the schematic in current format with a conversion report',
    needs: 'schematic',
  },
  {
    path: 'pcb upgrade',
    usage: 'pcb upgrade',
    description: 'Re-emit the board in current format with a conversion report',
    needs: 'board',
  },
  {
    path: 'jobset list',
    usage: 'jobset list',
    description: 'List built-in output job sets (§9)',
    needs: 'none',
  },
  {
    path: 'jobset run',
    usage: 'jobset run <name>',
    description: 'Run a job set identically to the Outputs tab',
    needs: 'both',
  },
];

export interface ParsedCli {
  command: CliCommandSpec | null;
  args: string[];
  options: Record<string, string | true>;
  error?: string | undefined;
}
