import { normalizePaint, type Paint } from '../model';
import { attrs } from './attrs';
import { num } from './num';

export function parseDefs(svg: string): Map<string, Paint> {
  const defs = new Map<string, Paint>();
  for (const m of svg.matchAll(/<(linearGradient|radialGradient)\b([^>]*)>([\s\S]*?)<\/\1>/g)) {
    const a = attrs(m[2] ?? '');
    if (!a.id) continue;
    const stops = [...(m[3] ?? '').matchAll(/<stop\b([^>]*?)\/?>/g)].map((s) => {
      const sa = attrs(s[1] ?? '');
      const style: Record<string, string> = {};
      for (const part of (sa.style ?? '').split(';')) {
        const [k, v] = part.split(':');
        if (k && v) style[k.trim()] = v.trim();
      }
      const offsetRaw = sa.offset ?? '0';
      return {
        offset: offsetRaw.endsWith('%') ? num(offsetRaw) / 100 : num(offsetRaw),
        color: sa['stop-color'] ?? style['stop-color'] ?? '#000000',
        opacity: num(sa['stop-opacity'] ?? style['stop-opacity'], 1),
      };
    });
    if (a['data-dockflow-gradient']) {
      try {
        defs.set(a.id, normalizePaint(JSON.parse(a['data-dockflow-gradient'])));
        continue;
      } catch {
        /* fall through to approximation */
      }
    }
    let angle = 0;
    if (m[1] === 'linearGradient') {
      const dx = num(a.x2, 1) - num(a.x1);
      const dy = num(a.y2) - num(a.y1);
      angle = (Math.atan2(dy, dx) * 180) / Math.PI;
    }
    defs.set(a.id, {
      type: 'gradient',
      gradientType: m[1] === 'linearGradient' ? 'linear' : 'radial',
      angle,
      aspectRatio: 1,
      stops: stops.length
        ? stops
        : [
            { offset: 0, color: '#000000', opacity: 1 },
            { offset: 1, color: '#ffffff', opacity: 1 },
          ],
    });
  }
  for (const m of svg.matchAll(/<pattern\b([^>]*)>([\s\S]*?)<\/pattern>/g)) {
    const a = attrs(m[1] ?? '');
    if (!a.id) continue;
    // Dockflow-exported patterns carry their exact definition; foreign
    // patterns approximate from tile size + first two colours found.
    if (a['data-dockflow-gradient']) {
      try {
        defs.set(a.id, normalizePaint(JSON.parse(a['data-dockflow-gradient'])));
        continue;
      } catch {
        /* fall through */
      }
    }
    if (a['data-dockflow-pattern']) {
      try {
        defs.set(a.id, JSON.parse(a['data-dockflow-pattern']) as Paint);
        continue;
      } catch {
        /* fall through to approximation */
      }
    }
    const colours = [...(m[2] ?? '').matchAll(/fill="([^"]+)"/g)].map((c) => c[1] ?? '');
    defs.set(a.id, {
      type: 'pattern',
      motif: 'checker',
      foreground: colours[0] ?? '#1c1c1e',
      background: colours[1] ?? '#ffffff',
      scale: Math.max(num(a.width, 16), 2),
      rotation: 0,
      offsetX: 0,
      offsetY: 0,
    });
  }
  return defs;
}
