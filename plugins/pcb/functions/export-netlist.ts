import { compileNets, placedPins, type Schematic } from './schematic';
import type { NetlistFormat } from './schematic-checks';

const spiceName = (name: string) => name.replace(/[^A-Za-z0-9_]/g, '_');

/** Netlist export in KiCad, Cadstar, OrCAD PCB II, PADS and SPICE dialects. */
export function exportNetlist(schematic: Schematic, format: NetlistFormat): string {
  const nets = compileNets(schematic).filter((net) => net.pins.length > 0);
  const components = schematic.symbols.filter((symbol) => !symbol.reference.startsWith('#'));
  if (format === 'kicad') {
    const lines = ['(export (version "E")', '  (components'];
    for (const symbol of components) {
      lines.push(
        `    (comp (ref "${symbol.reference}") (value "${symbol.value}") (footprint "${symbol.footprint}") (libsource (lib "${symbol.libId.split(':')[0] ?? ''}") (part "${symbol.libId.split(':')[1] ?? symbol.libId}")))`,
      );
    }
    lines.push('  )', '  (nets');
    nets.forEach((net, index) => {
      const nodes = net.pins
        .map((pin) => `(node (ref "${pin.reference}") (pin "${pin.pin}"))`)
        .join(' ');
      lines.push(`    (net (code "${index + 1}") (name "${net.name}") ${nodes})`);
    });
    lines.push('  )', ')');
    return `${lines.join('\n')}\n`;
  }
  if (format === 'spice') {
    const lines = ['* Dockflow SPICE netlist'];
    for (const symbol of components) {
      const nodes = placedPins(schematic, symbol).map((pin) => {
        const net = nets.find((candidate) =>
          candidate.pins.some((p) => p.reference === symbol.reference && p.pin === pin.number),
        );
        return spiceName(net?.name ?? `NC_${symbol.reference}_${pin.number}`);
      });
      lines.push(`${symbol.reference} ${nodes.join(' ')} ${symbol.value || symbol.libId}`);
    }
    lines.push('.end');
    return `${lines.join('\n')}\n`;
  }
  if (format === 'pads') {
    const lines = ['*PADS-PCB*', '*PART*'];
    for (const symbol of components) lines.push(`${symbol.reference} ${symbol.footprint || 'DIP'}`);
    lines.push('*NET*');
    for (const net of nets) {
      lines.push(`*SIGNAL* ${net.name}`);
      lines.push(net.pins.map((pin) => `${pin.reference}.${pin.pin}`).join(' '));
    }
    lines.push('*END*');
    return `${lines.join('\n')}\n`;
  }
  if (format === 'cadstar') {
    const lines = ['# Cadstar netlist (Dockflow)'];
    for (const symbol of components) {
      lines.push(`PART ${symbol.reference} ${symbol.footprint || 'UNKNOWN'} ${symbol.value}`);
    }
    for (const net of nets) {
      lines.push(
        `NET ${net.name} ${net.pins.map((pin) => `${pin.reference}.${pin.pin}`).join(' ')}`,
      );
    }
    return `${lines.join('\n')}\n`;
  }
  // orcadpcb2
  const lines = ['( { OrCAD PCB II netlist (Dockflow) }'];
  for (const symbol of components) {
    lines.push(`  ( ${symbol.reference} ${symbol.footprint || 'DIP'} ${symbol.value} )`);
  }
  for (const net of nets) {
    lines.push(
      `  ( Net ${net.name} ${net.pins.map((pin) => `${pin.reference}-${pin.pin}`).join(' ')} )`,
    );
  }
  lines.push(')');
  return `${lines.join('\n')}\n`;
}
