import type { GeneratedDrawing } from './drawings';

export function drawingToDxf(generated: GeneratedDrawing, sheetIndex = 0): string {
  const sheet = generated.sheets[sheetIndex];
  if (!sheet) throw new Error(`drawing has no sheet ${sheetIndex}`);
  const layers = [...new Set(sheet.primitives.map((p) => p.layer))];
  const lines: string[] = [
    '0',
    'SECTION',
    '2',
    'HEADER',
    '9',
    '$INSUNITS',
    '70',
    '4',
    '0',
    'ENDSEC',
    '0',
    'SECTION',
    '2',
    'TABLES',
    '0',
    'TABLE',
    '2',
    'LAYER',
    '70',
    String(layers.length),
  ];
  for (const layer of layers) {
    lines.push('0', 'LAYER', '2', layer, '70', '0', '62', '7', '6', 'CONTINUOUS');
  }
  lines.push('0', 'ENDTAB', '0', 'ENDSEC', '0', 'SECTION', '2', 'ENTITIES');
  const pair = (code: number, value: string | number) => lines.push(String(code), String(value));
  const num = (value: number) => value.toFixed(4);
  for (const primitive of sheet.primitives) {
    if (primitive.kind === 'line') {
      pair(0, 'LINE');
      pair(8, primitive.layer);
      pair(10, num(primitive.a[0]));
      pair(20, num(primitive.a[1]));
      pair(30, '0');
      pair(11, num(primitive.b[0]));
      pair(21, num(primitive.b[1]));
      pair(31, '0');
    } else if (primitive.kind === 'polyline' || primitive.kind === 'polygon') {
      pair(0, 'LWPOLYLINE');
      pair(8, primitive.layer);
      pair(90, primitive.points.length);
      pair(70, primitive.kind === 'polygon' || primitive.closed ? 1 : 0);
      for (const point of primitive.points) {
        pair(10, num(point[0]));
        pair(20, num(point[1]));
      }
    } else if (primitive.kind === 'circle') {
      pair(0, 'CIRCLE');
      pair(8, primitive.layer);
      pair(10, num(primitive.centre[0]));
      pair(20, num(primitive.centre[1]));
      pair(30, '0');
      pair(40, num(primitive.radiusMm));
    } else {
      pair(0, 'TEXT');
      pair(8, primitive.layer);
      pair(10, num(primitive.at[0]));
      pair(20, num(primitive.at[1]));
      pair(30, '0');
      pair(40, num(primitive.sizeMm));
      pair(1, primitive.text.replaceAll('\n', ' '));
    }
  }
  lines.push('0', 'ENDSEC', '0', 'EOF');
  return `${lines.join('\n')}\n`;
}
