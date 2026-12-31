import { linearToHex } from './linear-to-hex';
import { BLEND_MODES, DISPLACEMENT, PREVIEWS, SHADOW_MODES } from './materials';
import { clamp } from './materials-clamp';
import { normalizePrincipled } from './normalize-principled';
import type { BlenderMaterial } from './scene-types';

const hex = (value: unknown, fallback: string): string =>
  typeof value === 'string' && /^#[0-9a-fA-F]{6}$/.test(value) ? value.toLowerCase() : fallback;

export function normalizeMaterial(value: unknown): BlenderMaterial {
  const m = (value ?? {}) as Partial<BlenderMaterial>;
  const principled = normalizePrincipled(m.principled);
  return {
    id: typeof m.id === 'string' && m.id ? m.id.slice(0, 100) : 'material',
    name: typeof m.name === 'string' && m.name.trim() ? m.name.trim().slice(0, 200) : 'Material',
    useNodes: m.useNodes !== false,
    principled,
    blendMode: BLEND_MODES.includes(m.blendMode as never) ? (m.blendMode as never) : 'opaque',
    shadowMode: SHADOW_MODES.includes(m.shadowMode as never) ? (m.shadowMode as never) : 'opaque',
    backfaceCulling: m.backfaceCulling === true,
    transparentShadow: m.transparentShadow === true,
    passIndex: Math.round(clamp(m.passIndex, 0, 100000, 0)),
    lineArtAlpha: clamp(m.lineArtAlpha, 0, 1, 1),
    displacementMethod: DISPLACEMENT.includes(m.displacementMethod as never)
      ? (m.displacementMethod as never)
      : 'bump',
    displacementMidlevel: clamp(m.displacementMidlevel, -10, 10, 0.5),
    displacementScale: clamp(m.displacementScale, -100, 100, 1),
    viewportColor: hex(m.viewportColor, linearToHex(principled.baseColor)),
    preview: PREVIEWS.includes(m.preview as never) ? (m.preview as never) : 'sphere',
    fakeUser: m.fakeUser === true,
    // Node tree shape is normalised by shader-nodes.ts on use;
    // preserve it verbatim here so saves never strip the graph.
    ...(m.nodeTree && Array.isArray(m.nodeTree.nodes) && Array.isArray(m.nodeTree.links)
      ? { nodeTree: m.nodeTree }
      : {}),
    // Paint slots (slice 23) are cleaned against image data-blocks
    // by normalizeImages; preserve them verbatim here.
    ...(Array.isArray(m.paintSlots) ? { paintSlots: m.paintSlots } : {}),
    ...(typeof m.activePaintSlot === 'number' ? { activePaintSlot: m.activePaintSlot } : {}),
  };
}
