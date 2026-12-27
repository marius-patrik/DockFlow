/**
 * KiCad slice 1 smoke: s-expression round-trip with unknown-node
 * preservation, schematic serialize→parse, connectivity, ERC, symbol
 * library search/parse, and MCP tool projection of the kicad router.
 */
import {
  compileNets, emptySchematic, newUuid, parseSchematic, runErc, serializeSchematic,
} from '../src/lib/kicad/schematic';
import { parseSexpr, serializeSexpr } from '../src/lib/kicad/sexpr';
import { parseSymbolLibrary, searchSymbols } from '../src/lib/kicad/symbol-library';

let failures = 0;
function check(name: string, condition: boolean) {
  console.log(`${condition ? 'ok' : 'FAIL'} ${name}`);
  if (!condition) failures++;
}

// S-expression round-trip incl. quoted strings and unknown nodes.
const sample = `(kicad_sch (version 20231120) (generator "eeschema")
  (uuid "11111111-1111-1111-1111-111111111111") (paper "A4")
  (future_field (nested "keep \\"me\\"") 42)
  (lib_symbols)
  (wire (pts (xy 10 10) (xy 20 10)) (stroke (width 0) (type default))
    (uuid "22222222-2222-2222-2222-222222222222"))
  (sheet_instances (path "/" (page "1"))) (embedded_fonts no))`;
const parsed = parseSchematic(sample);
check('unknown node preserved', parsed.preserved.length === 1);
check('wire parsed', parsed.wires.length === 1 && parsed.wires[0]?.points.length === 2);
const reserialised = serializeSchematic(parsed);
check('unknown node re-emitted', reserialised.includes('future_field') && reserialised.includes('keep'));
check('sexpr round-trip stable', serializeSexpr(parseSexpr(reserialised)).length > 0);

// Build a divider: VCC - R1 - node MID - R2 - GND, label on MID.
const schematic = emptySchematic();
const place = (libId: string, reference: string, value: string, x: number, y: number) => ({
  uuid: newUuid(), libId, reference, value, footprint: '', x, y, angle: 0,
});
schematic.symbols.push(
  place('power:VCC', '#PWR1', 'VCC', 50, 30),
  place('Device:R', 'R1', '10k', 50, 40),
  place('Device:R', 'R2', '10k', 50, 55),
  place('power:GND', '#PWR2', 'GND', 50, 70),
);
const wire = (points: Array<[number, number]>) => ({ uuid: newUuid(), points });
schematic.wires.push(
  wire([[50, 30], [50, 36.19]]),          // VCC to R1 pin 1 (y-3.81)
  wire([[50, 43.81], [50, 51.19]]),       // R1 pin 2 to R2 pin 1
  wire([[50, 58.81], [50, 70]]),          // R2 pin 2 to GND
);
schematic.labels.push({ uuid: newUuid(), text: 'MID', x: 50, y: 47.5, kind: 'label' });

const nets = compileNets(schematic);
const names = nets.map((net) => net.name);
check('VCC net compiled', names.includes('VCC'));
check('GND net compiled', names.includes('GND'));
check('MID label net compiled', names.includes('MID'));
const mid = nets.find((net) => net.name === 'MID');
check('MID joins R1.2 and R2.1', mid?.pins.length === 2);
check('ERC clean on divider', runErc(schematic).length === 0);

// Serialize → parse round-trip keeps symbols/wires/labels.
const roundTripped = parseSchematic(serializeSchematic(schematic));
check('round-trip symbols', roundTripped.symbols.length === 4);
check('round-trip wires', roundTripped.wires.length === 3);
check('round-trip labels', roundTripped.labels[0]?.text === 'MID');
check('round-trip embedded symbols', roundTripped.embeddedSymbols.length >= 3);
check('round-trip nets stable', compileNets(roundTripped).map((n) => n.name).join() === names.join());

// ERC catches duplicate references and floating pins.
const broken = emptySchematic();
broken.symbols.push(place('Device:R', 'R1', '1k', 20, 20), place('Device:C', 'R1', '1u', 40, 20));
const markers = runErc(broken);
check('ERC duplicate reference', markers.some((m) => m.rule === 'duplicate_reference'));
check('ERC unconnected pin', markers.some((m) => m.rule === 'unconnected_pin'));

// Symbol library search + .kicad_sym parse.
check('library search resistor', searchSymbols('resistor')[0]?.libId === 'Device:R');
const library = parseSymbolLibrary(parseSexpr(`(kicad_symbol_lib (version 20231120)
  (symbol "Device:Test" (property "Reference" "U" (at 0 0 0))
    (symbol "Test_1_1" (rectangle (start -2.54 2.54) (end 2.54 -2.54))
      (pin input line (at -5.08 0 0) (length 2.54) (name "IN") (number "1")))))`));
check('kicad_sym parse', library[0]?.libId === 'Device:Test' && library[0]?.pins[0]?.name === 'IN');

// MCP projection: kicad procedures become dockflow_kicad_* tools.
const { appRouter } = await import('../src/server/trpc');
const { buildToolRegistry } = await import('../src/server/mcp/build-tool-registry');
const kicadTools = buildToolRegistry(appRouter).filter((tool) =>
  tool.name.startsWith('dockflow_kicad_'),
);
check('MCP kicad tools projected', kicadTools.length >= 8);
console.log(`  tools: ${kicadTools.map((tool) => tool.name).join(', ')}`);

if (failures > 0) {
  console.error(`${failures} kicad smoke check(s) failed`);
  process.exit(1);
}
console.log('kicad smoke: all ok');
