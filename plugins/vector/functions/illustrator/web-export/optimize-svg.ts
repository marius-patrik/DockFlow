import type { SvgWebOptions } from './web-export-types';

/** Save for Web SVG options applied to exported SVG markup. */
export function optimizeSvg(svg: string, options: SvgWebOptions): string {
  let out = svg;
  const decimals = Math.max(0, Math.min(6, options.decimals));
  out = out.replace(/-?\d+\.\d+/g, (match) => {
    const value = Number(match);
    return Number.isFinite(value) ? String(Number(value.toFixed(decimals))) : match;
  });
  if (options.cssMode === 'style-attributes') {
    out = out.replace(
      /\s(fill|stroke|opacity|fill-opacity|stroke-opacity)="([^"]+)"/g,
      (_m, prop: string, value: string) => ` style="${prop}:${value}"`,
    );
    // Merge duplicate style attributes on one tag.
    out = out.replace(/<[^>]+>/g, (tag) => {
      const styles = [...tag.matchAll(/\sstyle="([^"]+)"/g)].map((m) => m[1]);
      if (styles.length < 2) return tag;
      let first = true;
      return tag.replace(/\sstyle="[^"]+"/g, () => {
        if (first) {
          first = false;
          return ` style="${styles.join(';')}"`;
        }
        return '';
      });
    });
  } else if (options.cssMode === 'style-element') {
    const classes = new Map<string, string>();
    out = out.replace(/<path([^>]*?)\sfill="([^"]+)"([^>]*?)\/>/g, (_m, pre, fill, post) => {
      if (!classes.has(fill)) classes.set(fill, `f${classes.size}`);
      return `<path${pre} class="${classes.get(fill)}"${post}/>`;
    });
    if (classes.size > 0) {
      const css = [...classes.entries()].map(([fill, cls]) => `.${cls}{fill:${fill}}`).join('');
      out = out.replace(/(<svg[^>]*>)/, `$1<style>${css}</style>`);
    }
  }
  if (options.fontMode === 'embed' && options.fontCss) {
    out = out.replace(/(<svg[^>]*>)/, `$1<style>${options.fontCss}</style>`);
  }
  if (!options.embedImages) {
    out = out.replace(/href="data:image\/[^"]+"/g, 'href="" data-dockflow-linked-image="true"');
  }
  if (options.responsive) {
    out = out.replace(/(<svg[^>]*?)\swidth="[^"]*"\sheight="[^"]*"/, '$1');
  }
  if (options.minify) {
    out = out
      .replace(/<!--[\s\S]*?-->/g, '')
      .replace(/>\s+</g, '><')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }
  return out;
}
