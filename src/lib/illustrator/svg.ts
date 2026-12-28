/** SVG import/export for the Vector scene model: path/rect/circle/ellipse/
 * line/polygon/polyline/text/groups, transforms, appearance stacks
 * (multiple fills/strokes as stacked paths), linear/radial gradients and
 * pattern paints via <defs>, full stroke attributes, blend modes, and
 * swatches/graphic styles in <metadata> for round-trip. Server-side via
 * the illustrator router. */

/** Split into declaration parts under ./svg/ so no single file is a god-file. */
export { parsePathData, importSvg } from './svg/part-01';
export type { ExportSvgOptions } from './svg/part-01';
export { exportSvg } from './svg/part-02';
