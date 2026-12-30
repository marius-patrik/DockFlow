/** UV test grid / colour grid image as SVG (checker + coloured
 * cells + coordinates), for checking stretch and orientation. */
export function uvTestGridSvg(size = 1024, cells = 8, colorGrid = true): string {
  const cell = size / cells;
  const parts: string[] = [
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">`,
  ];
  for (let y = 0; y < cells; y++)
    for (let x = 0; x < cells; x++) {
      const hue = Math.round(((x + y * cells) / (cells * cells)) * 360);
      const fill = colorGrid
        ? `hsl(${hue} 65% ${(x + y) % 2 === 0 ? 55 : 40}%)`
        : (x + y) % 2 === 0
          ? '#cccccc'
          : '#666666';
      parts.push(
        `<rect x="${x * cell}" y="${y * cell}" width="${cell}" height="${cell}" fill="${fill}"/>`,
      );
      if (colorGrid)
        parts.push(
          `<text x="${x * cell + cell / 2}" y="${y * cell + cell / 2}" font-family="sans-serif" font-size="${cell / 4}" fill="#ffffff" text-anchor="middle" dominant-baseline="middle">${x},${cells - 1 - y}</text>`,
        );
    }
  parts.push('</svg>');
  return parts.join('');
}
