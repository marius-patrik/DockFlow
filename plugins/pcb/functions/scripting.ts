/**
 * Python scripting, action plugins and headless CLI contracts
 * (slice 18, parity §12). Pure logic: plugin package metadata
 * (PCM-compatible), plugin discovery from project/account directory
 * listings, the example gallery, the documented `pcbnew` API surface,
 * a static safety scan, script-mutation application, and the
 * `kicad-cli`-style command catalogue + argv parser. Execution lives
 * server-side (`packages/server/src/kicad-scripting.ts`) in a sandboxed
 * Python subprocess; scripts never run in the client.
 */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import type { Board } from './board';
import { newUuid } from './schematic';

/* ------------------------------------------------------------------ */
/* Plugin packages (PCM-compatible metadata)                           */
/* ------------------------------------------------------------------ */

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

function asRecord(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
}
const asString = (value: unknown, fallback = '') => (typeof value === 'string' ? value : fallback);

/**
 * Parse a PCM `metadata.json`. PCM packages carry `identifier`,
 * `name`, `type`, `author`, `license`/`licence` and a `versions`
 * array; Dockflow action commands ride in `dockflow.commands`
 * (name/description/entry/className/showToolbarButton). Invalid
 * packages are reported, never silently accepted.
 */
export function parsePluginMetadata(
  text: string,
  scope: 'project' | 'account',
  root: string,
): PluginParseResult {
  const problems: string[] = [];
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch (error) {
    ignoreCaughtError(
      'parse kicad plugin metadata',
      error,
      'invalid JSON is reported to the user in the problems list',
    );
    return { plugin: null, problems: ['metadata.json is not valid JSON'] };
  }
  const meta = asRecord(raw);
  const identifier = asString(meta.identifier);
  const name = asString(meta.name);
  const type = asString(meta.type, 'plugin');
  if (!identifier || !IDENTIFIER_RE.test(identifier))
    problems.push(`invalid or missing identifier: ${identifier || '(empty)'}`);
  if (!name) problems.push('missing name');
  if (type !== 'plugin') problems.push(`type is "${type}", not "plugin"`);
  const versions = Array.isArray(meta.versions) ? meta.versions.map(asRecord) : [];
  const latest = versions[versions.length - 1] ?? {};
  const dockflow = asRecord(meta.dockflow);
  const rawCommands = Array.isArray(dockflow.commands) ? dockflow.commands : [];
  const commands: PluginCommand[] = [];
  for (const entry of rawCommands.map(asRecord)) {
    const commandName = asString(entry.name);
    const file = asString(entry.entry, 'main.py');
    if (!commandName) {
      problems.push('a dockflow command is missing its name');
      continue;
    }
    if (file.includes('..') || file.startsWith('/')) {
      problems.push(`command "${commandName}" entry escapes the package: ${file}`);
      continue;
    }
    commands.push({
      name: commandName,
      description: asString(entry.description),
      entry: file,
      className: asString(entry.className) || undefined,
      showToolbarButton: entry.showToolbarButton !== false,
    });
  }
  if (problems.length) return { plugin: null, problems };
  return {
    plugin: {
      identifier,
      name,
      description: asString(meta.description),
      type: 'plugin',
      author: asString(asRecord(meta.author).name, asString(meta.author)),
      licence: asString(meta.licence, asString(meta.license)),
      version: asString(latest.version, asString(meta.version, '0.0.0')),
      kicadVersion: asString(latest.kicad_version, asString(latest.kicadVersion)),
      commands,
      scope,
      root,
    },
    problems,
  };
}

/* ------------------------------------------------------------------ */
/* Plugin discovery                                                    */
/* ------------------------------------------------------------------ */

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

/**
 * Discover action plugins in one scope directory listing. A package
 * is a directory containing `metadata.json`; loose `.py` files that
 * define an `ActionPlugin` subclass (KiCad's classic layout) become
 * single-command packages. Project scope shadows account scope for
 * the same identifier when both listings are merged by the caller.
 */
export function discoverPlugins(
  files: PluginFile[],
  scope: 'project' | 'account',
): DiscoveryResult {
  const problems: string[] = [];
  const plugins: DiscoveredPlugin[] = [];
  const byRoot = new Map<string, PluginFile[]>();
  for (const file of files) {
    const clean = file.path.replace(/^\.\//, '');
    const slash = clean.lastIndexOf('/');
    const root = slash >= 0 ? clean.slice(0, slash) : '';
    byRoot.set(root, [...(byRoot.get(root) ?? []), { ...file, path: clean }]);
  }
  const packagedRoots = new Set<string>();
  for (const [root, entries] of byRoot) {
    const metadata = entries.find((file) => file.path === `${root}/metadata.json`);
    if (!metadata) continue;
    packagedRoots.add(root);
    const { plugin, problems: parseProblems } = parsePluginMetadata(metadata.content, scope, root);
    problems.push(...parseProblems.map((p) => `${root}: ${p}`));
    if (!plugin) continue;
    const sources: Record<string, string> = {};
    for (const file of entries) {
      if (file.path.endsWith('.py')) sources[file.path.slice(root.length + 1)] = file.content;
    }
    // Commands without declared entries fall back to ActionPlugin
    // classes found in the package sources.
    if (!plugin.commands.length) {
      for (const [entry, source] of Object.entries(sources)) {
        for (const command of actionPluginClasses(source, entry)) plugin.commands.push(command);
      }
    }
    for (const command of plugin.commands) {
      if (!(command.entry in sources))
        problems.push(`${root}: command "${command.name}" entry ${command.entry} not found`);
    }
    plugins.push({ ...plugin, sources });
  }
  // Loose classic action plugins outside any package.
  for (const file of files) {
    const clean = file.path.replace(/^\.\//, '');
    if (!clean.endsWith('.py')) continue;
    const slash = clean.lastIndexOf('/');
    const root = slash >= 0 ? clean.slice(0, slash) : '';
    if (packagedRoots.has(root)) continue;
    const classes = actionPluginClasses(file.content, clean.slice(slash + 1));
    if (!classes.length) continue;
    const stem = clean.slice(slash + 1, -3);
    plugins.push({
      identifier: `local.${stem.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`,
      name: classes[0]?.name ?? stem,
      description: classes[0]?.description ?? '',
      type: 'plugin',
      author: '',
      licence: '',
      version: '0.0.0',
      kicadVersion: '',
      commands: classes,
      scope,
      root,
      sources: { [clean.slice(slash + 1)]: file.content },
    });
  }
  return { plugins, problems };
}

/** Merge scopes: project packages shadow account ones by identifier. */
export function mergePluginScopes(
  project: DiscoveryResult,
  account: DiscoveryResult,
): DiscoveryResult {
  const seen = new Set(project.plugins.map((plugin) => plugin.identifier));
  return {
    plugins: [
      ...project.plugins,
      ...account.plugins.filter((plugin) => !seen.has(plugin.identifier)),
    ],
    problems: [...project.problems, ...account.problems],
  };
}

/** Find `class X(pcbnew.ActionPlugin)` definitions in Python source. */
export function actionPluginClasses(source: string, entry: string): PluginCommand[] {
  const commands: PluginCommand[] = [];
  const classRe = /^class\s+(\w+)\s*\(([^)]*)\)\s*:/gm;
  for (const match of source.matchAll(classRe)) {
    if (!/(^|[,\s])(\w+\.)?ActionPlugin\b/.test(match[2] ?? '')) continue;
    const className = match[1] ?? '';
    const body = source.slice(match.index, match.index + 4000);
    const nameMatch = body.match(/self\.name\s*=\s*["']([^"']+)["']/);
    const descMatch = body.match(/self\.description\s*=\s*["']([^"']+)["']/);
    commands.push({
      name: nameMatch?.[1] ?? className,
      description: descMatch?.[1] ?? '',
      entry,
      className,
      showToolbarButton: !/self\.show_toolbar_button\s*=\s*False/.test(body),
    });
  }
  return commands;
}

/* ------------------------------------------------------------------ */
/* Static safety scan (the sandbox enforces; this explains)            */
/* ------------------------------------------------------------------ */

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

/**
 * Static scan reported before a run. The server sandbox (audit
 * hooks + resource limits + no network) is the enforcement; this
 * scan just tells the user up front what will be refused.
 */
export function scanScriptSafety(source: string): SafetyFinding[] {
  const findings: SafetyFinding[] = [];
  source.split('\n').forEach((text, index) => {
    const code = text.replace(/#.*$/, '');
    for (const { pattern, reason } of FORBIDDEN_PATTERNS) {
      // `if __name__ == "__main__":` is idiomatic and harmless.
      if (reason === 'dunder access' && /__name__|__main__/.test(code)) continue;
      if (pattern.test(code)) findings.push({ line: index + 1, reason, text: text.trim() });
    }
  });
  return findings;
}

/* ------------------------------------------------------------------ */
/* Script mutations                                                    */
/* ------------------------------------------------------------------ */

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

const finite = (value: number, fallback: number) => (Number.isFinite(value) ? value : fallback);

/** Apply validated script mutations to a board copy. */
export function applyScriptMutations(board: Board, mutations: ScriptMutation[]): MutationResult {
  const next: Board = structuredClone(board);
  const warnings: string[] = [];
  let applied = 0;
  const find = (reference: string) => next.footprints.find((fp) => fp.reference === reference);
  const netIdFor = (name: string) => {
    const existing = next.nets.find((net) => net.name === name);
    if (existing) return existing.id;
    const id = Math.max(0, ...next.nets.map((net) => net.id)) + 1;
    next.nets.push({ id, name });
    return id;
  };
  for (const mutation of mutations.slice(0, 10000)) {
    switch (mutation.kind) {
      case 'addTrack':
        next.tracks.push({
          uuid: newUuid(),
          start: [finite(mutation.start[0], 0), finite(mutation.start[1], 0)],
          end: [finite(mutation.end[0], 0), finite(mutation.end[1], 0)],
          width: Math.max(0.01, finite(mutation.width, 0.25)),
          layer: mutation.layer || 'F.Cu',
          netId: netIdFor(mutation.net),
        });
        applied++;
        break;
      case 'addVia':
        next.vias.push({
          uuid: newUuid(),
          x: finite(mutation.at[0], 0),
          y: finite(mutation.at[1], 0),
          size: Math.max(0.1, finite(mutation.size, 0.8)),
          drill: Math.max(0.05, finite(mutation.drill, 0.4)),
          layers: ['F.Cu', 'B.Cu'],
          netId: netIdFor(mutation.net),
        });
        applied++;
        break;
      case 'deleteTrack':
        if (next.tracks[mutation.index]) {
          next.tracks.splice(mutation.index, 1);
          applied++;
        } else warnings.push(`deleteTrack: no track at index ${mutation.index}`);
        break;
      case 'setDesignRule':
        next.setup[mutation.field] = Math.max(0, finite(mutation.value, 0));
        applied++;
        break;
      default: {
        const fp = find(mutation.reference);
        if (!fp) {
          warnings.push(`${mutation.kind}: no footprint ${mutation.reference}`);
          break;
        }
        if (mutation.kind === 'moveFootprint') {
          const dx = finite(mutation.x, fp.x) - fp.x;
          const dy = finite(mutation.y, fp.y) - fp.y;
          fp.x += dx;
          fp.y += dy;
          for (const pad of fp.pads) {
            pad.x += dx;
            pad.y += dy;
          }
        } else if (mutation.kind === 'rotateFootprint')
          fp.angle = ((finite(mutation.angle, 0) % 360) + 360) % 360;
        else if (mutation.kind === 'flipFootprint') fp.layer = mutation.layer;
        else if (mutation.kind === 'setReference') fp.reference = mutation.next;
        else if (mutation.kind === 'setValue') fp.value = mutation.value;
        else if (mutation.kind === 'setLocked') fp.locked = mutation.locked;
        else if (mutation.kind === 'deleteFootprint')
          next.footprints = next.footprints.filter((item) => item !== fp);
        applied++;
      }
    }
  }
  return { board: next, applied, warnings };
}

/* ------------------------------------------------------------------ */
/* Example gallery + documented API surface                            */
/* ------------------------------------------------------------------ */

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

/* ------------------------------------------------------------------ */
/* Headless CLI                                                        */
/* ------------------------------------------------------------------ */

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

/** Split a command line respecting single/double quotes. */
export function splitCommandLine(line: string): string[] {
  const tokens: string[] = [];
  let current = '';
  let quote: string | null = null;
  for (const char of line.trim()) {
    if (quote) {
      if (char === quote) quote = null;
      else current += char;
    } else if (char === '"' || char === "'") quote = char;
    else if (/\s/.test(char)) {
      if (current) tokens.push(current);
      current = '';
    } else current += char;
  }
  if (current) tokens.push(current);
  return tokens;
}

export function parseCliCommand(line: string): ParsedCli {
  const tokens = splitCommandLine(line.replace(/^kicad-cli\s+/, ''));
  if (!tokens.length || tokens[0] === 'help' || tokens[0] === '--help')
    return { command: null, args: tokens.slice(1), options: {} };
  if (tokens[0] === '--version')
    return {
      command: CLI_COMMANDS[0] as CliCommandSpec,
      args: [],
      options: {},
    };
  // Longest catalogue path that prefixes the tokens wins.
  const spec = [...CLI_COMMANDS]
    .sort((a, b) => b.path.split(' ').length - a.path.split(' ').length)
    .find((candidate) => candidate.path.split(' ').every((word, index) => tokens[index] === word));
  if (!spec)
    return {
      command: null,
      args: tokens,
      options: {},
      error: `unknown command: ${tokens.join(' ')} (try "help")`,
    };
  const rest = tokens.slice(spec.path.split(' ').length);
  const args: string[] = [];
  const options: Record<string, string | true> = {};
  for (let i = 0; i < rest.length; i++) {
    const token = rest[i] as string;
    if (token.startsWith('--')) {
      const [key, inline] = token.slice(2).split('=', 2);
      if (inline !== undefined) options[key as string] = inline;
      else if (rest[i + 1] && !rest[i + 1]?.startsWith('--'))
        options[key as string] = rest[++i] as string;
      else options[key as string] = true;
    } else args.push(token);
  }
  return { command: spec, args, options };
}

export function cliHelp(topic?: string): string {
  const lines = ['Dockflow KiCad CLI (kicad-cli compatible subset)', ''];
  for (const spec of CLI_COMMANDS) {
    if (topic && !spec.path.startsWith(topic)) continue;
    lines.push(`  ${spec.usage}`, `      ${spec.description}`);
  }
  lines.push('', 'Exit codes: 0 success, 1 check violations, 2 usage error.');
  return lines.join('\n');
}
