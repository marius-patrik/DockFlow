/**
 * Python scripting + plugins + headless CLI (slice 18, §12).
 * Scripts run server-side in a sandboxed Python subprocess:
 * audit hooks refuse file/process/network access, resource limits
 * cap CPU/memory/output, the environment is minimal, argv-only
 * spawn, hard timeout. The injected `pcbnew` module is a
 * Dockflow shim over the open board; mutations are collected and
 * applied (validated) in TypeScript, never written by Python.
 * Running code is host-access gated, like SPICE runs.
 */
import { spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { applyScriptMutations } from '@dockflow/client/lib/kicad/apply-script-mutations';
import { type Board, parseBoard, runDrc, serializeBoard } from '@dockflow/client/lib/kicad/board';
import { bomFile } from '@dockflow/client/lib/kicad/bom-file';
import { cliHelp } from '@dockflow/client/lib/kicad/cli-help';
import { drcReport } from '@dockflow/client/lib/kicad/drc-report';
import { ercReport } from '@dockflow/client/lib/kicad/erc-report';
import { exportBoardSvg } from '@dockflow/client/lib/kicad/export-board-svg';
import { exportNetlist } from '@dockflow/client/lib/kicad/export-netlist';
import { exportSchematicSvg } from '@dockflow/client/lib/kicad/export-schematic-svg';
import { exportStep } from '@dockflow/client/lib/kicad/export-step';
import { fabricationDrawing } from '@dockflow/client/lib/kicad/fabrication-drawing';
import { gerberJobFile } from '@dockflow/client/lib/kicad/gerber-job-file';
import type { OutputFile } from '@dockflow/client/lib/kicad/manufacturing';
import { BUILTIN_JOBS } from '@dockflow/client/lib/kicad/manufacturing-outputs';
import { parseCliCommand } from '@dockflow/client/lib/kicad/parse-cli-command';
import { plotDrill } from '@dockflow/client/lib/kicad/plot-drill';
import { plotGerbers } from '@dockflow/client/lib/kicad/plot-gerbers';
import { positionFile } from '@dockflow/client/lib/kicad/position-file';
import { runDrcFull } from '@dockflow/client/lib/kicad/run-drc-full';
import { runErcFull } from '@dockflow/client/lib/kicad/run-erc-full';
import { runOutputJob } from '@dockflow/client/lib/kicad/run-output-job';
import {
  parseSchematic,
  type Schematic,
  serializeSchematic,
} from '@dockflow/client/lib/kicad/schematic';
import type { ScriptMutation } from '@dockflow/client/lib/kicad/scripting';
import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';

const PYTHON = process.env.DOCKFLOW_PYTHON ?? 'python3';
const RESULT_MARKER = '__DOCKFLOW_RESULT__';

/** Python harness: pcbnew/dockflow shims + sandbox, then user code. */
const HARNESS = String.raw`
import io, json, math, sys, types

payload = json.loads(sys.stdin.read())
board_data = payload["board"]
schematic_data = payload["schematic"]
mutations = []
registered = []
logs = []

# --- sandbox: audit hooks + resource limits (before user code) ---
try:
    import resource
    resource.setrlimit(resource.RLIMIT_CPU, (5, 5))
    resource.setrlimit(resource.RLIMIT_AS, (512 * 1024 * 1024,) * 2)
    resource.setrlimit(resource.RLIMIT_FSIZE, (1024 * 1024,) * 2)
except Exception:
    pass

BLOCKED = ("socket.", "subprocess.", "os.system", "os.exec", "os.spawn",
           "os.fork", "ctypes.", "urllib.", "ftplib.", "smtplib.")
def audit(event, args):
    if event.startswith(BLOCKED):
        raise PermissionError("sandbox: " + event + " is not allowed")
    if event == "open":
        path = str(args[0]) if args else ""
        mode = str(args[1]) if len(args) > 1 else "r"
        if any(c in mode for c in "wxa+"):
            raise PermissionError("sandbox: writing files is not allowed")
        if not (path.startswith(sys.prefix) or path.startswith(sys.base_prefix)):
            raise PermissionError("sandbox: reading host files is not allowed")
sys.addaudithook(audit)

# --- pcbnew shim ---
pcbnew = types.ModuleType("pcbnew")
def FromMM(mm):
    return int(round(float(mm) * 1000000))
def ToMM(iu):
    return float(iu) / 1000000.0
pcbnew.FromMM = FromMM
pcbnew.ToMM = ToMM

class VECTOR2I:
    def __init__(self, x=0, y=0):
        self.x = int(x); self.y = int(y)
    def __repr__(self):
        return "VECTOR2I(%d, %d)" % (self.x, self.y)
pcbnew.VECTOR2I = VECTOR2I

net_names = {n["id"]: n["name"] for n in board_data.get("nets", [])}

class NETINFO_ITEM:
    def __init__(self, net):
        self._net = net
    def GetNetname(self):
        return self._net["name"]
    def GetNetCode(self):
        return self._net["id"]

class PAD:
    def __init__(self, fp, pad):
        self._fp = fp; self._pad = pad
    def GetNumber(self):
        return self._pad["number"]
    def GetNetname(self):
        return net_names.get(self._pad.get("netId", 0), "")
    def GetPosition(self):
        return VECTOR2I(FromMM(self._pad["x"]), FromMM(self._pad["y"]))
    def GetSize(self):
        return VECTOR2I(FromMM(self._pad["width"]), FromMM(self._pad["height"]))

class FOOTPRINT:
    def __init__(self, fp):
        self._fp = fp
    def GetReference(self):
        return self._fp["reference"]
    def SetReference(self, value):
        mutations.append({"kind": "setReference", "reference": self._fp["reference"], "next": str(value)})
        self._fp["reference"] = str(value)
    def GetValue(self):
        return self._fp["value"]
    def SetValue(self, value):
        mutations.append({"kind": "setValue", "reference": self._fp["reference"], "value": str(value)})
        self._fp["value"] = str(value)
    def GetFPIDAsString(self):
        return self._fp.get("libId", "")
    def GetPosition(self):
        return VECTOR2I(FromMM(self._fp["x"]), FromMM(self._fp["y"]))
    def SetPosition(self, pos):
        x, y = ToMM(pos.x), ToMM(pos.y)
        dx, dy = x - self._fp["x"], y - self._fp["y"]
        self._fp["x"], self._fp["y"] = x, y
        for pad in self._fp.get("pads", []):
            pad["x"] += dx; pad["y"] += dy
        mutations.append({"kind": "moveFootprint", "reference": self._fp["reference"], "x": x, "y": y})
    def GetOrientationDegrees(self):
        return self._fp.get("angle", 0)
    def SetOrientationDegrees(self, angle):
        self._fp["angle"] = float(angle)
        mutations.append({"kind": "rotateFootprint", "reference": self._fp["reference"], "angle": float(angle)})
    def GetLayer(self):
        return self._fp.get("layer", "F.Cu")
    def SetLayer(self, layer):
        self._fp["layer"] = str(layer)
        mutations.append({"kind": "flipFootprint", "reference": self._fp["reference"], "layer": str(layer)})
    def Flip(self, pos, flip_left_right=True):
        self.SetLayer("B.Cu" if self.GetLayer() == "F.Cu" else "F.Cu")
    def IsLocked(self):
        return bool(self._fp.get("locked"))
    def SetLocked(self, locked):
        self._fp["locked"] = bool(locked)
        mutations.append({"kind": "setLocked", "reference": self._fp["reference"], "locked": bool(locked)})
    def Pads(self):
        return [PAD(self._fp, pad) for pad in self._fp.get("pads", [])]

class PCB_TRACK:
    def __init__(self, board=None, track=None, index=-1):
        self._track = track or {"start": [0, 0], "end": [0, 0], "width": 0.25,
                                "layer": "F.Cu", "netId": 0}
        self._index = index
        self._net = net_names.get(self._track.get("netId", 0), "")
    def GetStart(self):
        s = self._track["start"]; return VECTOR2I(FromMM(s[0]), FromMM(s[1]))
    def GetEnd(self):
        e = self._track["end"]; return VECTOR2I(FromMM(e[0]), FromMM(e[1]))
    def SetStart(self, pos):
        self._track["start"] = [ToMM(pos.x), ToMM(pos.y)]
    def SetEnd(self, pos):
        self._track["end"] = [ToMM(pos.x), ToMM(pos.y)]
    def GetWidth(self):
        return FromMM(self._track.get("width", 0.25))
    def SetWidth(self, width):
        self._track["width"] = ToMM(width)
    def GetLayer(self):
        return self._track.get("layer", "F.Cu")
    def SetLayer(self, layer):
        self._track["layer"] = str(layer)
    def GetNetname(self):
        return self._net
    def SetNetname(self, name):
        self._net = str(name)

class PCB_VIA:
    def __init__(self, board=None, via=None):
        self._via = via or {"x": 0, "y": 0, "size": 0.8, "drill": 0.4, "netId": 0}
        self._net = net_names.get(self._via.get("netId", 0), "")
    def GetPosition(self):
        return VECTOR2I(FromMM(self._via["x"]), FromMM(self._via["y"]))
    def SetPosition(self, pos):
        self._via["x"], self._via["y"] = ToMM(pos.x), ToMM(pos.y)
    def GetWidth(self):
        return FromMM(self._via.get("size", 0.8))
    def SetWidth(self, width):
        self._via["size"] = ToMM(width)
    def GetDrillValue(self):
        return FromMM(self._via.get("drill", 0.4))
    def SetDrill(self, drill):
        self._via["drill"] = ToMM(drill)
    def GetNetname(self):
        return self._net
    def SetNetname(self, name):
        self._net = str(name)

class ZONE:
    def __init__(self, zone):
        self._zone = zone
    def GetNetname(self):
        return net_names.get(self._zone.get("netId", 0), "")
    def GetLayer(self):
        return self._zone.get("layer", "F.Cu")

class BOARD_DESIGN_SETTINGS:
    def __init__(self, setup):
        self._setup = setup
    @property
    def clearance(self):
        return self._setup.get("clearance", 0.2)
    @clearance.setter
    def clearance(self, value):
        self._setup["clearance"] = float(value)
        mutations.append({"kind": "setDesignRule", "field": "clearance", "value": float(value)})
    @property
    def trackWidth(self):
        return self._setup.get("trackWidth", 0.25)
    @trackWidth.setter
    def trackWidth(self, value):
        self._setup["trackWidth"] = float(value)
        mutations.append({"kind": "setDesignRule", "field": "trackWidth", "value": float(value)})
    @property
    def viaSize(self):
        return self._setup.get("viaSize", 0.8)
    @viaSize.setter
    def viaSize(self, value):
        self._setup["viaSize"] = float(value)
        mutations.append({"kind": "setDesignRule", "field": "viaSize", "value": float(value)})
    @property
    def viaDrill(self):
        return self._setup.get("viaDrill", 0.4)
    @viaDrill.setter
    def viaDrill(self, value):
        self._setup["viaDrill"] = float(value)
        mutations.append({"kind": "setDesignRule", "field": "viaDrill", "value": float(value)})

class BOARD:
    def GetFootprints(self):
        return [FOOTPRINT(fp) for fp in board_data.get("footprints", [])]
    def GetTracks(self):
        return [PCB_TRACK(self, t, i) for i, t in enumerate(board_data.get("tracks", []))]
    def GetVias(self):
        return [PCB_VIA(self, v) for v in board_data.get("vias", [])]
    def Zones(self):
        return [ZONE(z) for z in board_data.get("zones", [])]
    def GetNets(self):
        return [NETINFO_ITEM(n) for n in board_data.get("nets", [])]
    def FindNet(self, name):
        for net in board_data.get("nets", []):
            if net["name"] == name:
                return NETINFO_ITEM(net)
        return None
    def GetDesignSettings(self):
        return BOARD_DESIGN_SETTINGS(board_data.setdefault("setup", {}))
    def GetCopperLayerCount(self):
        return sum(1 for l in board_data.get("layers", []) if l["name"].endswith(".Cu"))
    def GetFileName(self):
        return payload.get("projectName", "dockflow") + ".kicad_pcb"
    def Add(self, item):
        if isinstance(item, PCB_TRACK):
            mutations.append({"kind": "addTrack", "start": item._track["start"],
                              "end": item._track["end"], "width": item._track["width"],
                              "layer": item._track["layer"], "net": item._net})
        elif isinstance(item, PCB_VIA):
            mutations.append({"kind": "addVia", "at": [item._via["x"], item._via["y"]],
                              "size": item._via["size"], "drill": item._via["drill"],
                              "net": item._net})
        else:
            raise TypeError("board.Add supports PCB_TRACK and PCB_VIA")
    def Remove(self, item):
        if isinstance(item, FOOTPRINT):
            mutations.append({"kind": "deleteFootprint", "reference": item.GetReference()})
        elif isinstance(item, PCB_TRACK) and item._index >= 0:
            mutations.append({"kind": "deleteTrack", "index": item._index})
        else:
            raise TypeError("board.Remove supports footprints and tracks")

_board = BOARD()
pcbnew.GetBoard = lambda: _board
pcbnew.BOARD = BOARD
pcbnew.FOOTPRINT = FOOTPRINT
pcbnew.PCB_TRACK = PCB_TRACK
pcbnew.PCB_VIA = PCB_VIA

class ActionPlugin:
    name = ""
    description = ""
    show_toolbar_button = True
    def defaults(self):
        pass
    def Run(self):
        pass
    def register(self):
        self.defaults()
        registered.append({"name": getattr(self, "name", "") or type(self).__name__,
                           "description": getattr(self, "description", ""),
                           "className": type(self).__name__,
                           "showToolbarButton": bool(getattr(self, "show_toolbar_button", True))})
        return self
pcbnew.ActionPlugin = ActionPlugin
sys.modules["pcbnew"] = pcbnew

dockflow = types.ModuleType("dockflow")
dockflow.board = board_data
dockflow.schematic = schematic_data
dockflow.erc = payload.get("erc", [])
dockflow.drc = payload.get("drc", [])
dockflow.project_name = payload.get("projectName", "dockflow")
def _log(message):
    logs.append(str(message))
dockflow.log = _log
sys.modules["dockflow"] = dockflow

# --- run user code with captured stdout ---
real_stdout = sys.stdout
captured = io.StringIO()
sys.stdout = captured
error = None
try:
    code = compile(payload["source"], "<dockflow-script>", "exec")
    namespace = {"__name__": "__main__", "__builtins__": __builtins__}
    exec(code, namespace)
    command = payload.get("pluginCommand")
    if command:
        target = None
        for value in namespace.values():
            if isinstance(value, type) and issubclass(value, ActionPlugin) and value is not ActionPlugin:
                instance = value()
                instance.defaults()
                if getattr(instance, "name", "") == command or type(instance).__name__ == command:
                    target = instance
                    break
        if target is None:
            raise LookupError("no action plugin command named " + command)
        target.Run()
except BaseException as exc:  # noqa: BLE001 - reported to the console
    import traceback
    error = "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))[-4000:]
finally:
    sys.stdout = real_stdout

result = {"output": captured.getvalue()[-65536:], "logs": logs[-200:],
          "mutations": mutations, "registered": registered, "error": error}
real_stdout.write("${RESULT_MARKER}" + json.dumps(result) + "\n")
`;

export interface ScriptRunResult {
  output: string;
  logs: string[];
  mutations: ScriptMutation[];
  registered: Array<{
    name: string;
    description: string;
    className: string;
    showToolbarButton: boolean;
  }>;
  error: string | null;
  applied: number;
  warnings: string[];
  board: Board;
  durationMs: number;
}

export async function runPythonScript(input: {
  source: string;
  board: Board;
  schematic: Schematic;
  projectName: string;
  pluginCommand?: string | undefined;
  timeoutMs?: number | undefined;
}): Promise<ScriptRunResult> {
  const started = Date.now();
  const dir = await mkdtemp(join(tmpdir(), 'dockflow-kicad-script-'));
  try {
    const harnessPath = join(dir, 'harness.py');
    await writeFile(harnessPath, HARNESS, 'utf8');
    const payload = JSON.stringify({
      source: input.source,
      board: { ...input.board, preserved: undefined },
      schematic: { ...input.schematic, preserved: undefined, embeddedSymbols: undefined },
      erc: runErcFull(input.schematic),
      drc: runDrc(input.board),
      projectName: input.projectName,
      pluginCommand: input.pluginCommand ?? null,
    });
    const raw = await new Promise<string>((resolve, reject) => {
      const child = spawn(PYTHON, ['-I', '-s', harnessPath], {
        cwd: dir,
        env: { PATH: '/usr/bin:/bin', PYTHONNOUSERSITE: '1', PYTHONDONTWRITEBYTECODE: '1' },
        stdio: ['pipe', 'pipe', 'pipe'],
      });
      let stdout = '';
      let stderr = '';
      const timer = setTimeout(() => child.kill('SIGKILL'), input.timeoutMs ?? 10_000);
      child.stdout.on('data', (chunk: Buffer) => {
        stdout += chunk.toString();
        if (stdout.length > 2_000_000) child.kill('SIGKILL');
      });
      child.stderr.on('data', (chunk: Buffer) => {
        stderr = (stderr + chunk.toString()).slice(-4000);
      });
      child.on('error', (error) => {
        clearTimeout(timer);
        reject(error);
      });
      child.on('close', () => {
        clearTimeout(timer);
        resolve(
          stdout ||
            `${RESULT_MARKER}${JSON.stringify({ output: '', logs: [], mutations: [], registered: [], error: stderr || 'script produced no result (timeout or crash)' })}`,
        );
      });
      child.stdin.end(payload);
    });
    const line = raw.split('\n').find((entry) => entry.startsWith(RESULT_MARKER));
    const parsed = JSON.parse(
      (line ?? '').slice(RESULT_MARKER.length) ||
        '{"output":"","logs":[],"mutations":[],"registered":[],"error":"no result"}',
    ) as Omit<ScriptRunResult, 'applied' | 'warnings' | 'board' | 'durationMs'>;
    const { board, applied, warnings } = applyScriptMutations(input.board, parsed.mutations);
    return { ...parsed, board, applied, warnings, durationMs: Date.now() - started };
  } finally {
    await rm(dir, { recursive: true, force: true }).catch((error: unknown) => {
      ignoreCaughtError(
        'line in kicad script runner',
        error,
        'best-effort teardown; the primary outcome is already decided',
      );
    });
  }
}

/* ------------------------------------------------------------------ */
/* Headless CLI executor                                               */
/* ------------------------------------------------------------------ */

export interface CliResult {
  exitCode: number;
  stdout: string;
  files: OutputFile[];
}

export function executeCli(input: {
  commandLine: string;
  board: Board;
  schematic: Schematic;
  projectName: string;
}): CliResult {
  const parsed = parseCliCommand(input.commandLine);
  if (parsed.error) return { exitCode: 2, stdout: parsed.error, files: [] };
  if (!parsed.command) return { exitCode: 0, stdout: cliHelp(parsed.args[0]), files: [] };
  const { board, schematic, projectName } = input;
  const outputDir =
    typeof parsed.options.output === 'string'
      ? parsed.options.output.replace(/^\/+|\/+$/g, '')
      : '';
  const place = (files: OutputFile[]) =>
    outputDir
      ? files.map((file) => ({ ...file, filename: `${outputDir}/${file.filename}` }))
      : files;
  const done = (files: OutputFile[], note: string): CliResult => ({
    exitCode: 0,
    stdout: [
      note,
      ...place(files).map((file) => `  ${file.filename} (${file.content.length} bytes)`),
    ].join('\n'),
    files: place(files),
  });
  switch (parsed.command.path) {
    case 'version':
      return {
        exitCode: 0,
        stdout: 'Dockflow KiCad CLI 1.0 (KiCad 9.x compatible subset)',
        files: [],
      };
    case 'sch erc': {
      const markers = runErcFull(schematic);
      const errors = markers.filter((marker) => marker.severity === 'error').length;
      const fail =
        errors > 0 || (parsed.options['exit-code-violations'] === true && markers.length > 0);
      return {
        exitCode: fail ? 1 : 0,
        stdout:
          parsed.options.format === 'json'
            ? ercReport(markers, 'json')
            : ercReport(markers, 'text'),
        files: [],
      };
    }
    case 'pcb drc': {
      const markers = runDrcFull(board);
      const errors = markers.filter((marker) => marker.severity === 'error').length;
      const fail =
        errors > 0 || (parsed.options['exit-code-violations'] === true && markers.length > 0);
      return {
        exitCode: fail ? 1 : 0,
        stdout:
          parsed.options.format === 'json'
            ? drcReport(markers, 'json')
            : drcReport(markers, 'text'),
        files: [],
      };
    }
    case 'pcb export gerbers':
      return done([...plotGerbers(board), gerberJobFile(board)], 'Gerbers plotted:');
    case 'pcb export drill':
      return done(plotDrill(board), 'Drill files plotted:');
    case 'pcb export pos':
      return done([positionFile(board)], 'Position file written:');
    case 'pcb export pdf':
      return done([fabricationDrawing(board, 'pdf')], 'Fabrication PDF written:');
    case 'pcb export step':
      return done([exportStep(board, projectName)], 'STEP model written:');
    case 'pcb export svg':
      return done([exportBoardSvg(board)], 'Board SVG written:');
    case 'sch export bom':
      return done([bomFile(schematic)], 'BOM written:');
    case 'sch export netlist': {
      const format = (
        typeof parsed.options.format === 'string' ? parsed.options.format : 'kicad'
      ) as 'kicad' | 'cadstar' | 'orcadpcb2' | 'pads' | 'spice';
      if (!['kicad', 'cadstar', 'orcadpcb2', 'pads', 'spice'].includes(format))
        return { exitCode: 2, stdout: `unknown netlist format: ${format}`, files: [] };
      return done(
        [{ filename: `${projectName}.net`, content: exportNetlist(schematic, format) }],
        'Netlist written:',
      );
    }
    case 'sch export svg':
      return done([exportSchematicSvg(schematic)], 'Schematic SVG written:');
    case 'sch upgrade': {
      const text = serializeSchematic(schematic);
      const reparsed = parseSchematic(text);
      return {
        exitCode: 0,
        stdout: `Schematic upgraded to current format: ${reparsed.symbols.length} symbols, ${reparsed.wires.length} wires, ${reparsed.labels.length} labels; unknown nodes preserved: ${reparsed.preserved.length}.`,
        files: [{ filename: `${projectName}.kicad_sch`, content: text }],
      };
    }
    case 'pcb upgrade': {
      const text = serializeBoard(board);
      const reparsed = parseBoard(text);
      return {
        exitCode: 0,
        stdout: `Board upgraded to current format: ${reparsed.footprints.length} footprints, ${reparsed.tracks.length} tracks, ${reparsed.vias.length} vias, ${reparsed.zones.length} zones; unknown nodes preserved: ${reparsed.preserved.length}.`,
        files: [{ filename: `${projectName}.kicad_pcb`, content: text }],
      };
    }
    case 'jobset list':
      return {
        exitCode: 0,
        stdout: BUILTIN_JOBS.map(
          (job) =>
            `${job.name}  [${job.kinds.join(', ')}]${job.preset ? ` preset=${job.preset}` : ''}`,
        ).join('\n'),
        files: [],
      };
    case 'jobset run': {
      const name = parsed.args.join(' ');
      const job = BUILTIN_JOBS.find(
        (candidate) => candidate.name.toLowerCase() === name.toLowerCase(),
      );
      if (!job)
        return {
          exitCode: 2,
          stdout: `unknown job set: ${name || '(none)'} — run "jobset list"`,
          files: [],
        };
      const result = runOutputJob(board, schematic, job, { projectName });
      return {
        exitCode: result.preflight.drcErrors ? 1 : 0,
        stdout: result.manifest,
        files: result.files,
      };
    }
    default:
      return { exitCode: 2, stdout: `unimplemented command: ${parsed.command.path}`, files: [] };
  }
}
