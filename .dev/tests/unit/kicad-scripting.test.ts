import { describe, expect, test } from 'bun:test';
import { actionPluginClasses } from '../../../packages/client/src/lib/kicad/action-plugin-classes';
import { applyScriptMutations } from '../../../packages/client/src/lib/kicad/apply-script-mutations';
import { emptyBoard } from '../../../packages/client/src/lib/kicad/board';
import { discoverPlugins } from '../../../packages/client/src/lib/kicad/discover-plugins';
import { mergePluginScopes } from '../../../packages/client/src/lib/kicad/merge-plugin-scopes';
import { parseCliCommand } from '../../../packages/client/src/lib/kicad/parse-cli-command';
import { parsePluginMetadata } from '../../../packages/client/src/lib/kicad/parse-plugin-metadata';
import { scanScriptSafety } from '../../../packages/client/src/lib/kicad/scan-script-safety';
import { emptySchematic } from '../../../packages/client/src/lib/kicad/schematic';
import { EXAMPLE_SCRIPTS } from '../../../packages/client/src/lib/kicad/scripting';
import { splitCommandLine } from '../../../packages/client/src/lib/kicad/split-command-line';
import { executeCli } from '../../../packages/server/src/execute-cli';
import { runPythonScript } from '../../../packages/server/src/run-python-script';

const boardWithR1 = () => {
  const board = emptyBoard();
  board.nets.push({ id: 1, name: 'GND' });
  board.footprints.push({
    uuid: 'fp-r1',
    libId: 'Resistor_SMD:R_0603',
    reference: 'R1',
    value: '10k',
    x: 50,
    y: 50,
    angle: 0,
    layer: 'F.Cu',
    courtyardWidth: 2,
    courtyardHeight: 1.4,
    pads: [
      {
        number: '1',
        type: 'smd',
        shape: 'rect',
        x: 49.2,
        y: 50,
        width: 0.8,
        height: 0.9,
        layers: ['F.Cu'],
        netId: 1,
      },
    ],
  });
  return board;
};

const METADATA = JSON.stringify({
  identifier: 'com.example.nudge',
  name: 'Nudge tools',
  type: 'plugin',
  author: { name: 'Example' },
  licence: 'MIT',
  versions: [{ version: '1.2.0', kicad_version: '9.0' }],
  dockflow: {
    commands: [{ name: 'Nudge R1 right', entry: 'main.py', className: 'NudgeR1' }],
  },
});
const PLUGIN_SOURCE = EXAMPLE_SCRIPTS[5]?.source ?? '';

describe('plugin packages + discovery', () => {
  test('PCM metadata parses; invalid packages are reported', () => {
    const { plugin, problems } = parsePluginMetadata(METADATA, 'project', 'nudge');
    expect(problems).toEqual([]);
    expect(plugin?.version).toBe('1.2.0');
    expect(plugin?.commands[0]?.name).toBe('Nudge R1 right');
    expect(parsePluginMetadata('{nope', 'project', 'x').plugin).toBeNull();
    const bad = parsePluginMetadata(
      JSON.stringify({ identifier: 'bad id!', type: 'symbol' }),
      'account',
      'x',
    );
    expect(bad.plugin).toBeNull();
    expect(bad.problems.length).toBeGreaterThan(1);
    const escaping = parsePluginMetadata(
      JSON.stringify({
        identifier: 'com.example.x',
        name: 'X',
        dockflow: { commands: [{ name: 'Evil', entry: '../evil.py' }] },
      }),
      'project',
      'x',
    );
    expect(escaping.plugin).toBeNull();
  });

  test('discovery finds packages + loose action plugins; project shadows account', () => {
    const project = discoverPlugins(
      [
        { path: 'nudge/metadata.json', content: METADATA },
        { path: 'nudge/main.py', content: PLUGIN_SOURCE },
        { path: 'loose.py', content: PLUGIN_SOURCE },
        { path: 'readme.txt', content: 'hi' },
      ],
      'project',
    );
    expect(project.plugins).toHaveLength(2);
    expect(project.plugins[0]?.commands[0]?.className).toBe('NudgeR1');
    expect(project.plugins[1]?.identifier).toBe('local.loose');
    const account = discoverPlugins(
      [
        { path: 'nudge/metadata.json', content: METADATA },
        { path: 'nudge/main.py', content: PLUGIN_SOURCE },
      ],
      'account',
    );
    const merged = mergePluginScopes(project, account);
    expect(merged.plugins.filter((p) => p.identifier === 'com.example.nudge')).toHaveLength(1);
    expect(merged.plugins[0]?.scope).toBe('project');
  });

  test('ActionPlugin classes are detected with name/description', () => {
    const commands = actionPluginClasses(PLUGIN_SOURCE, 'main.py');
    expect(commands).toHaveLength(1);
    expect(commands[0]?.name).toBe('Nudge R1 right');
    expect(commands[0]?.showToolbarButton).toBe(true);
  });
});

describe('safety scan + mutations', () => {
  test('scan flags host access, allows idiomatic scripts', () => {
    expect(scanScriptSafety(EXAMPLE_SCRIPTS[0]?.source ?? '')).toEqual([]);
    const findings = scanScriptSafety('import os\nos.system("id")\nopen("/etc/passwd")');
    expect(findings.length).toBeGreaterThanOrEqual(2);
  });

  test('mutations move pads with the footprint and validate', () => {
    const { board, applied, warnings } = applyScriptMutations(boardWithR1(), [
      { kind: 'moveFootprint', reference: 'R1', x: 60, y: 55 },
      { kind: 'setDesignRule', field: 'clearance', value: 0.15 },
      { kind: 'addTrack', start: [0, 0], end: [10, 0], width: 0.25, layer: 'F.Cu', net: 'NEW' },
      { kind: 'moveFootprint', reference: 'R99', x: 0, y: 0 },
    ]);
    expect(applied).toBe(3);
    expect(warnings).toHaveLength(1);
    expect(board.footprints[0]?.x).toBe(60);
    expect(board.footprints[0]?.pads[0]?.x).toBeCloseTo(59.2);
    expect(board.setup.clearance).toBe(0.15);
    expect(board.nets.some((net) => net.name === 'NEW')).toBe(true);
  });
});

describe('CLI parsing + execution', () => {
  test('argv parsing: longest path, options, quotes, kicad-cli prefix', () => {
    expect(splitCommandLine('jobset run "Full release"')).toEqual([
      'jobset',
      'run',
      'Full release',
    ]);
    const parsed = parseCliCommand('kicad-cli pcb drc --format=json --exit-code-violations');
    expect(parsed.command?.path).toBe('pcb drc');
    expect(parsed.options.format).toBe('json');
    expect(parsed.options['exit-code-violations']).toBe(true);
    expect(parseCliCommand('frobnicate').error).toContain('unknown command');
    expect(parseCliCommand('--version').command?.path).toBe('version');
  });

  test('ERC/DRC exit codes, exports, upgrade, job sets', () => {
    const board = boardWithR1();
    const schematic = emptySchematic();
    const base = { board, schematic, projectName: 'demo' };
    expect(executeCli({ ...base, commandLine: 'version' }).exitCode).toBe(0);
    expect(executeCli({ ...base, commandLine: 'help' }).stdout).toContain('pcb export gerbers');
    const drc = executeCli({ ...base, commandLine: 'pcb drc --format json' });
    expect(() => JSON.parse(drc.stdout)).not.toThrow();
    const gerbers = executeCli({ ...base, commandLine: 'pcb export gerbers --output fab' });
    expect(gerbers.exitCode).toBe(0);
    expect(gerbers.files.length).toBe(10);
    expect(gerbers.files.every((file) => file.filename.startsWith('fab/'))).toBe(true);
    expect(executeCli({ ...base, commandLine: 'sch export bom' }).files[0]?.filename).toContain(
      '.csv',
    );
    expect(executeCli({ ...base, commandLine: 'pcb export step' }).files[0]?.content).toContain(
      'ISO-10303',
    );
    const upgrade = executeCli({ ...base, commandLine: 'pcb upgrade' });
    expect(upgrade.stdout).toContain('1 footprints');
    expect(upgrade.files[0]?.content).toContain('kicad_pcb');
    expect(executeCli({ ...base, commandLine: 'jobset list' }).stdout).toContain('Full release');
    const job = executeCli({ ...base, commandLine: 'jobset run "Fabrication (KiCad)"' });
    expect(job.files.some((file) => file.filename.endsWith('MANIFEST.txt'))).toBe(true);
    expect(executeCli({ ...base, commandLine: 'jobset run Nope' }).exitCode).toBe(2);
  });
});

describe('sandboxed Python execution', () => {
  test('pcbnew script reads + mutates the board', async () => {
    const result = await runPythonScript({
      source: [
        'import pcbnew',
        'board = pcbnew.GetBoard()',
        'fp = board.GetFootprints()[0]',
        'print(fp.GetReference(), fp.GetValue(), fp.Pads()[0].GetNetname())',
        'pos = fp.GetPosition()',
        'fp.SetPosition(pcbnew.VECTOR2I(pos.x + pcbnew.FromMM(5), pos.y))',
        'track = pcbnew.PCB_TRACK(board)',
        'track.SetStart(pcbnew.VECTOR2I(pcbnew.FromMM(10), pcbnew.FromMM(10)))',
        'track.SetEnd(pcbnew.VECTOR2I(pcbnew.FromMM(20), pcbnew.FromMM(10)))',
        'track.SetNetname("GND")',
        'board.Add(track)',
      ].join('\n'),
      board: boardWithR1(),
      schematic: emptySchematic(),
      projectName: 'demo',
    });
    expect(result.error).toBeNull();
    expect(result.output).toContain('R1 10k GND');
    expect(result.applied).toBe(2);
    expect(result.board.footprints[0]?.x).toBe(55);
    expect(result.board.tracks).toHaveLength(1);
  });

  test('action plugin registers and runs by command name', async () => {
    const result = await runPythonScript({
      source: PLUGIN_SOURCE,
      board: boardWithR1(),
      schematic: emptySchematic(),
      projectName: 'demo',
      pluginCommand: 'Nudge R1 right',
    });
    expect(result.error).toBeNull();
    expect(result.registered[0]?.name).toBe('Nudge R1 right');
    expect(result.board.footprints[0]?.x).toBe(51);
  });

  test('sandbox refuses host file/process/network access', async () => {
    for (const source of [
      'open("/etc/passwd").read()',
      'import subprocess\nsubprocess.run(["id"])',
      'import socket\nsocket.create_connection(("example.com", 80))',
      'import os\nos.system("id")',
    ]) {
      const result = await runPythonScript({
        source,
        board: boardWithR1(),
        schematic: emptySchematic(),
        projectName: 'demo',
      });
      expect(result.error).not.toBeNull();
      expect(result.applied).toBe(0);
    }
  }, 30_000);
});
