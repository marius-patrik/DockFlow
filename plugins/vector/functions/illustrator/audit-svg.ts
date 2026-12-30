import { SVG_UNSUPPORTED, type SvgAudit } from './format-fidelity';

export function auditSvg(svg: string): SvgAudit {
  const count = (tag: string) => (svg.match(new RegExp(`<${tag}[\\s>/]`, 'gi')) ?? []).length;
  const blends = new Set<string>();
  for (const m of svg.matchAll(/mix-blend-mode\s*:\s*([a-z-]+)/gi)) blends.add(m[1] ?? '');
  return {
    paths:
      count('path') +
      count('rect') +
      count('circle') +
      count('ellipse') +
      count('line') +
      count('polygon') +
      count('polyline'),
    gradients: count('linearGradient') + count('radialGradient'),
    patterns: count('pattern'),
    texts: count('text'),
    symbols: count('symbol') + count('use'),
    masks: count('mask') + count('clipPath'),
    blendModes: [...blends].sort(),
    cssRules: (svg.match(/<style[\s>]/gi) ?? []).length,
    unsupported: SVG_UNSUPPORTED.filter((tag) => count(tag) > 0),
  };
}
