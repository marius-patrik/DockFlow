/** Seti SVGs carry no fill; force currentColor so colour modes work. */
export function setiSvg(svg: string): string {
  return svg.replace('<svg ', '<svg fill="currentColor" ');
}
