import { f3 } from '@dockflow/lib/pcb/manufacturing-plots-f3';

/** Minimal valid PDF (uncompressed content stream) for drawings/plots. */
export function pdfFromDrawItems(
  title: string,
  widthMm: number,
  heightMm: number,
  draw: (api: {
    line: (x1: number, y1: number, x2: number, y2: number, width: number) => void;
    rect: (x: number, y: number, w: number, h: number, filled: boolean) => void;
    circle: (x: number, y: number, r: number, filled: boolean) => void;
    text: (x: number, y: number, size: number, value: string) => void;
  }) => void,
): string {
  const pt = 72 / 25.4;
  const ops: string[] = ['0.1 0.1 0.1 RG', '0.1 0.1 0.1 rg'];
  const px = (v: number) => f3(v * pt);
  const py = (v: number) => f3((heightMm - v) * pt);
  draw({
    line: (x1, y1, x2, y2, width) =>
      ops.push(`${px(width)} w`, `${px(x1)} ${py(y1)} m ${px(x2)} ${py(y2)} l S`),
    rect: (x, y, w, h, filled) =>
      ops.push(`${px(x)} ${py(y + h)} ${px(w)} ${px(h)} re ${filled ? 'f' : 'S'}`),
    circle: (x, y, r, filled) => {
      const k = 0.5523 * r;
      ops.push(
        `${px(x + r)} ${py(y)} m`,
        `${px(x + r)} ${py(y - k)} ${px(x + k)} ${py(y - r)} ${px(x)} ${py(y - r)} c`,
        `${px(x - k)} ${py(y - r)} ${px(x - r)} ${py(y - k)} ${px(x - r)} ${py(y)} c`,
        `${px(x - r)} ${py(y + k)} ${px(x - k)} ${py(y + r)} ${px(x)} ${py(y + r)} c`,
        `${px(x + k)} ${py(y + r)} ${px(x + r)} ${py(y + k)} ${px(x + r)} ${py(y)} c`,
        filled ? 'f' : 'S',
      );
    },
    text: (x, y, size, value) =>
      ops.push(
        'BT',
        `/F1 ${f3(size * pt)} Tf`,
        `${px(x)} ${py(y)} Td`,
        `(${value.replaceAll(/[()\\]/g, '')}) Tj`,
        'ET',
      ),
  });
  const stream = ops.join('\n');
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${f3(widthMm * pt)} ${f3(heightMm * pt)}] /Resources << /Font << /F1 5 0 R >> >> /Contents 4 0 R >>`,
    `<< /Length ${stream.length} >>\nstream\n${stream}\nendstream`,
    '<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>',
    `<< /Title (${title.replaceAll(/[()\\]/g, '')}) /Creator (Dockflow) >>`,
  ];
  let pdf = '%PDF-1.4\n';
  const offsets: number[] = [];
  objects.forEach((object, index) => {
    offsets.push(pdf.length);
    pdf += `${index + 1} 0 obj\n${object}\nendobj\n`;
  });
  const xref = pdf.length;
  pdf += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const offset of offsets) pdf += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdf += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R /Info 6 0 R >>\nstartxref\n${xref}\n%%EOF\n`;
  return pdf;
}
