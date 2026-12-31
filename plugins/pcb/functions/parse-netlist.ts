import type { ImportedNetlist } from './import-export';
import { newReport } from './new-report';

export function parseNetlist(
  text: string,
  format: 'kicad' | 'cadstar' | 'orcadpcb2' | 'pads',
): ImportedNetlist {
  const report = newReport(`netlist (${format})`);
  const components: ImportedNetlist['components'] = [];
  const nets: ImportedNetlist['nets'] = [];
  if (format === 'kicad') {
    for (const match of text.matchAll(
      /\(comp \(ref "([^"]+)"\) \(value "([^"]*)"\)(?: \(footprint "([^"]*)"\))?/g,
    )) {
      components.push({
        reference: match[1] as string,
        value: match[2] ?? '',
        footprint: match[3] ?? '',
      });
    }
    for (const line of text.split('\n')) {
      const match = line.match(/\(net \(code "\d+"\) \(name "([^"]*)"\)(.*)/);
      if (!match) continue;
      const pins = [
        ...(match[2] as string).matchAll(/\(node \(ref "([^"]+)"\) \(pin "([^"]+)"\)\)/g),
      ].map((node) => ({ reference: node[1] as string, pin: node[2] as string }));
      nets.push({ name: match[1] as string, pins });
    }
  } else if (format === 'pads') {
    let section = '';
    let current: ImportedNetlist['nets'][number] | null = null;
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line === '*PART*' || line === '*NET*' || line === '*END*') section = line;
      else if (line.startsWith('*SIGNAL*')) {
        current = { name: line.replace('*SIGNAL*', '').trim(), pins: [] };
        nets.push(current);
      } else if (section === '*PART*' && line && !line.startsWith('*')) {
        const [reference, footprint] = line.split(/\s+/);
        if (reference) components.push({ reference, value: '', footprint: footprint ?? '' });
      } else if (section === '*NET*' && current && line) {
        for (const token of line.split(/\s+/)) {
          const [reference, pin] = token.split('.');
          if (reference && pin) current.pins.push({ reference, pin });
        }
      }
    }
  } else if (format === 'cadstar') {
    for (const raw of text.split('\n')) {
      const line = raw.trim();
      if (line.startsWith('PART ')) {
        const [, reference, footprint, ...value] = line.split(/\s+/);
        if (reference) {
          components.push({ reference, footprint: footprint ?? '', value: value.join(' ') });
        }
      } else if (line.startsWith('NET ')) {
        const [, name, ...pins] = line.split(/\s+/);
        nets.push({
          name: name ?? '',
          pins: pins.flatMap((token) => {
            const [reference, pin] = token.split('.');
            return reference && pin ? [{ reference, pin }] : [];
          }),
        });
      }
    }
  } else {
    // OrCAD PCB II: ( REF FOOTPRINT VALUE ) and ( Net NAME REF-PIN ... )
    for (const match of text.matchAll(/\(\s*Net\s+(\S+)\s+([^)]*)\)/g)) {
      nets.push({
        name: match[1] as string,
        pins: (match[2] as string)
          .trim()
          .split(/\s+/)
          .flatMap((token) => {
            const dash = token.lastIndexOf('-');
            return dash > 0
              ? [{ reference: token.slice(0, dash), pin: token.slice(dash + 1) }]
              : [];
          }),
      });
    }
    for (const match of text.matchAll(/\(\s*([A-Za-z]+\d+)\s+(\S+)\s+([^)]*)\)/g)) {
      if (match[1] === 'Net') continue;
      components.push({
        reference: match[1] as string,
        footprint: match[2] as string,
        value: (match[3] as string).trim(),
      });
    }
  }
  report.mapped.push(`${components.length} components`, `${nets.length} nets`);
  return { components, nets, report };
}
