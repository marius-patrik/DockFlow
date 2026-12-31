/** Image slice 26 (§41) detail rules — see .agents/plans/image-detail-verification.md. */
import {
  clampDetail as clamp,
  type Point,
  type Rect,
  type Rgb,
} from '@dockflow/lib/image/image-detail/catalogue';

/* ---------------- Layers ---------------- */

export function layerBoundsReport(
  canvas: { width: number; height: number },
  layers: { name: string; bounds: Rect | null }[],
) {
  const reports = layers.map((layer) => {
    const b = layer.bounds;
    const offCanvas =
      !b ||
      b.x + b.width <= 0 ||
      b.y + b.height <= 0 ||
      b.x >= canvas.width ||
      b.y >= canvas.height;
    const clipped = b
      ? b.x < 0 || b.y < 0 || b.x + b.width > canvas.width || b.y + b.height > canvas.height
      : false;
    return { name: layer.name, bounds: b, offCanvas, clipped };
  });
  const present = layers.map((l) => l.bounds).filter((b): b is Rect => !!b);
  const union = present.length
    ? {
        x: Math.min(0, ...present.map((b) => b.x)),
        y: Math.min(0, ...present.map((b) => b.y)),
        width:
          Math.max(canvas.width, ...present.map((b) => b.x + b.width)) -
          Math.min(0, ...present.map((b) => b.x)),
        height:
          Math.max(canvas.height, ...present.map((b) => b.y + b.height)) -
          Math.min(0, ...present.map((b) => b.y)),
      }
    : { x: 0, y: 0, width: canvas.width, height: canvas.height };
  const content = present.length
    ? {
        x: Math.min(...present.map((b) => b.x)),
        y: Math.min(...present.map((b) => b.y)),
        width:
          Math.max(...present.map((b) => b.x + b.width)) - Math.min(...present.map((b) => b.x)),
        height:
          Math.max(...present.map((b) => b.y + b.height)) - Math.min(...present.map((b) => b.y)),
      }
    : null;
  return { layers: reports, revealAll: union, trimToContent: content };
}

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

export function gradientDitherCheck(from: number, to: number, steps: number) {
  // Count distinct bands with and without ordered dithering.
  const plain = new Set<number>();
  const dithered = new Set<number>();
  for (let i = 0; i < steps; i++) {
    const t = steps > 1 ? i / (steps - 1) : 0;
    const value = from + (to - from) * t;
    plain.add(Math.round(value));
    for (let y = 0; y < 4; y++)
      dithered.add(Math.round(value + (BAYER4[(y * 4 + (i % 4)) % 16]! / 16 - 0.5)));
  }
  return {
    bandsWithoutDither: plain.size,
    levelsWithDither: dithered.size,
    bandingVisible: plain.size < steps / 2,
    ditherHelps: dithered.size >= plain.size,
  };
}

export function compApplyPlan(
  comp: { name: string; state: Record<string, { visible: boolean; opacity: number }> },
  layers: { id: string; name: string; artboardId?: string }[],
) {
  const warnings: string[] = [];
  const apply: { layerId: string; visible: boolean; opacity: number }[] = [];
  for (const [layerId, state] of Object.entries(comp.state)) {
    const layer = layers.find((l) => l.id === layerId);
    if (!layer) {
      warnings.push(`Layer ${layerId} in comp "${comp.name}" no longer exists; skipped.`);
      continue;
    }
    if (layer.artboardId)
      warnings.push(
        `"${layer.name}" sits on artboard ${layer.artboardId}; comp state applies inside that artboard only.`,
      );
    apply.push({ layerId, visible: state.visible, opacity: state.opacity });
  }
  const untouched = layers.filter((l) => !(l.id in comp.state)).map((l) => l.name);
  if (untouched.length)
    warnings.push(`Comp does not capture: ${untouched.join(', ')} (left as-is).`);
  return { apply, warnings, partial: warnings.length > 0 };
}

/* ---------------- Painting ---------------- */

export function brushHud(
  start: { size: number; hardness: number },
  drag: { dx: number; dy: number },
  angleDeg = 0,
  roundness = 1,
) {
  return {
    size: clamp(Math.round(start.size + drag.dx), 1, 5000),
    hardness: clamp(Math.round(start.hardness - drag.dy), 0, 100),
    angleDeg: ((angleDeg % 180) + 180) % 180,
    roundness: clamp(roundness, 0.01, 1),
  };
}

export function symmetryTransforms(
  center: Point,
  segments: number,
  mirror: boolean,
): { rotationDeg: number; mirrored: boolean; apply: (p: Point) => Point }[] {
  const out: { rotationDeg: number; mirrored: boolean; apply: (p: Point) => Point }[] = [];
  const count = Math.max(1, Math.round(segments));
  for (let i = 0; i < count; i++) {
    for (const mirrored of mirror ? [false, true] : [false]) {
      const rotationDeg = (360 / count) * i;
      const rad = (rotationDeg * Math.PI) / 180;
      out.push({
        rotationDeg,
        mirrored,
        apply: (p: Point) => {
          const dx = (mirrored ? -1 : 1) * (p.x - center.x);
          const dy = p.y - center.y;
          return {
            x: center.x + dx * Math.cos(rad) - dy * Math.sin(rad),
            y: center.y + dx * Math.sin(rad) + dy * Math.cos(rad),
          };
        },
      });
    }
  }
  return out;
}

export function cloneOverlayPoint(
  point: Point,
  overlay: { scale: number; rotationDeg: number; flipX: boolean; flipY: boolean; offset: Point },
): Point {
  const rad = (overlay.rotationDeg * Math.PI) / 180;
  const x = (overlay.flipX ? -1 : 1) * point.x * overlay.scale;
  const y = (overlay.flipY ? -1 : 1) * point.y * overlay.scale;
  return {
    x: x * Math.cos(rad) - y * Math.sin(rad) + overlay.offset.x,
    y: x * Math.sin(rad) + y * Math.cos(rad) + overlay.offset.y,
  };
}

/* ---------------- Collaboration / a11y / i18n ---------------- */

export function transformPin(
  pin: Point,
  matrix: [number, number, number, number, number, number],
): Point {
  const [a, b, c, d, e, f] = matrix;
  return { x: a * pin.x + c * pin.y + e, y: b * pin.x + d * pin.y + f };
}

export function versionCompare(
  a: { name: string; width: number; height: number; layers: string[] },
  b: { name: string; width: number; height: number; layers: string[] },
) {
  return {
    renamed: a.name !== b.name ? { from: a.name, to: b.name } : null,
    resized:
      a.width !== b.width || a.height !== b.height
        ? { from: `${a.width}×${a.height}`, to: `${b.width}×${b.height}` }
        : null,
    layersAdded: b.layers.filter((l) => !a.layers.includes(l)),
    layersRemoved: a.layers.filter((l) => !b.layers.includes(l)),
    identical:
      a.name === b.name &&
      a.width === b.width &&
      a.height === b.height &&
      a.layers.join('\n') === b.layers.join('\n'),
  };
}

export function i18nCoverage(locales: Record<string, string[]>, base = 'en') {
  const baseKeys = new Set(locales[base] ?? []);
  const report: Record<
    string,
    { total: number; translated: number; missing: string[]; coveragePct: number }
  > = {};
  for (const [locale, keys] of Object.entries(locales)) {
    const present = new Set(keys);
    const missing = [...baseKeys].filter((k) => !present.has(k)).sort();
    report[locale] = {
      total: baseKeys.size,
      translated: baseKeys.size - missing.length,
      missing,
      coveragePct: baseKeys.size ? ((baseKeys.size - missing.length) / baseKeys.size) * 100 : 100,
    };
  }
  return report;
}

export function contrastRatio(a: Rgb, b: Rgb): number {
  const luminance = (c: Rgb) => {
    const channel = (v: number) => {
      const s = v / 255;
      return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
    };
    return 0.2126 * channel(c.r) + 0.7152 * channel(c.g) + 0.0722 * channel(c.b);
  };
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi! + 0.05) / (lo! + 0.05);
}

export function uiScaleCheck(panelWidth: number, contentMinWidth: number, scalePct: number) {
  const needed = contentMinWidth * (scalePct / 100);
  return {
    scalePct,
    neededWidth: Math.round(needed),
    clipped: needed > panelWidth,
    fitsAt: [100, 125, 150, 175, 200].filter((s) => contentMinWidth * (s / 100) <= panelWidth),
  };
}

/* ---------------- Performance ---------------- */

export function operationLogHash(
  ops: { action: string; params?: Record<string, unknown> }[],
): string {
  // FNV-1a over canonical JSON — replaying the same log in the same
  // order always lands on the same composite hash.
  const canonical = ops
    .map(
      (op) =>
        `${op.action}:${JSON.stringify(op.params ?? {}, Object.keys(op.params ?? {}).sort())}`,
    )
    .join('|');
  let hash = 0x811c9dc5;
  for (let i = 0; i < canonical.length; i++) {
    hash ^= canonical.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, '0');
}

export function tileCachePlan(
  tiles: { id: string; bytes: number; lastUsed: number }[],
  ceilingBytes: number,
  incomingBytes: number,
) {
  const used = tiles.reduce((sum, t) => sum + t.bytes, 0);
  if (incomingBytes > ceilingBytes)
    return {
      evict: [] as string[],
      fits: false,
      error: `Tile of ${incomingBytes} bytes exceeds the ${ceilingBytes}-byte ceiling; refused before allocation.`,
      usedAfter: used,
    };
  const evict: string[] = [];
  let freed = 0;
  const lru = [...tiles].sort((a, b) => a.lastUsed - b.lastUsed);
  for (const tile of lru) {
    if (used - freed + incomingBytes <= ceilingBytes) break;
    evict.push(tile.id);
    freed += tile.bytes;
  }
  return {
    evict,
    fits: used - freed + incomingBytes <= ceilingBytes,
    error: null as string | null,
    usedAfter: used - freed + incomingBytes,
  };
}

export function scratchReadout(input: {
  width: number;
  height: number;
  layers: number;
  historyStates: number;
  tileBytes: number;
}) {
  const frameBytes = input.width * input.height * 4;
  const documentBytes = frameBytes * Math.max(1, input.layers);
  const historyBytes = frameBytes * input.historyStates;
  return {
    frameBytes,
    documentBytes,
    historyBytes,
    tileBytes: input.tileBytes,
    totalBytes: documentBytes + historyBytes + input.tileBytes,
    totalMb: Math.round(((documentBytes + historyBytes + input.tileBytes) / 1048576) * 10) / 10,
  };
}
