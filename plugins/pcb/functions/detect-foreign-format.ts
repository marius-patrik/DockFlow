/** Classify a foreign design file by content; binary CAD gets a report. */
export function detectForeignFormat(
  filename: string,
  head: string,
): { format: string; importable: boolean; note: string } {
  const lower = filename.toLowerCase();
  if (head.includes('<eagle')) {
    return {
      format: lower.endsWith('.brd')
        ? 'Eagle board'
        : lower.endsWith('.lbr')
          ? 'Eagle library'
          : 'Eagle schematic',
      importable: true,
      note: 'XML import',
    };
  }
  if (head.startsWith('\xd0\xcf\x11\xe0') || head.charCodeAt(0) === 0xd0) {
    return {
      format: lower.endsWith('.pcbdoc')
        ? 'Altium board (binary OLE)'
        : lower.endsWith('.schdoc')
          ? 'Altium schematic (binary OLE)'
          : 'OLE compound document',
      importable: false,
      note: 'Binary Altium document: export ASCII/netlist from Altium, or import the .PrjPcb manifest',
    };
  }
  if (lower.endsWith('.brd') && !head.trimStart().startsWith('<')) {
    return {
      format: 'Allegro/OrCAD board (binary)',
      importable: false,
      note: 'Binary Allegro .brd needs a translator export (IPC-2581/ODB++/netlist) — import that instead',
    };
  }
  if (head.trimStart().startsWith('{')) {
    return { format: 'EasyEDA JSON', importable: true, note: 'JSON shape import' };
  }
  if (/^v \d+/m.test(head)) return { format: 'gEDA schematic', importable: true, note: 'text' };
  if (head.includes('*PADS-PCB*')) return { format: 'PADS ASCII', importable: true, note: 'text' };
  if (head.includes('DocumentPath=')) {
    return { format: 'Altium project', importable: true, note: 'manifest' };
  }
  return { format: 'unknown', importable: false, note: 'unrecognised header' };
}
