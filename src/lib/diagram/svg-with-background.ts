/** Paint a background rect behind an exported SVG, sized from its
 * viewBox (falling back to width/height attributes). A null colour
 * leaves the SVG transparent and unchanged. */
export function svgWithBackground(svg: string, colour: string | null): string {
  if (!colour) return svg;
  const viewBox = svg.match(/viewBox="([\d.eE+-]+) ([\d.eE+-]+) ([\d.eE+-]+) ([\d.eE+-]+)"/);
  const width = svg.match(/\bwidth="([\d.]+)"/)?.[1];
  const height = svg.match(/\bheight="([\d.]+)"/)?.[1];
  const [x, y, w, h] = viewBox
    ? [viewBox[1], viewBox[2], viewBox[3], viewBox[4]]
    : ['0', '0', width ?? '100%', height ?? '100%'];
  const rect = `<rect x="${x}" y="${y}" width="${w}" height="${h}" fill="${colour}"/>`;
  return svg.replace(/(<svg[^>]*>)/, `$1${rect}`);
}
