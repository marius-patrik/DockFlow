import { createFromSpec } from './create-from-spec';
import { INTENT_PRESETS } from './lifecycle';
import type { TemplateDef } from './lifecycle-templates';
import type { VectorDocument } from './model';
import { specFromPreset } from './spec-from-preset';
import { ILLUSTRATOR_TEXT_FONT_SIZE } from './text';

function templateDocument(
  name: string,
  presetId: string,
  shapes: { x: number; y: number; w: number; h: number; color: string }[],
  headline: string,
): VectorDocument {
  const preset = INTENT_PRESETS.find((p) => p.id === presetId) ?? INTENT_PRESETS[0];
  const doc = createFromSpec(specFromPreset(preset, name));
  doc.nodes = [
    ...shapes.map((shape, index) => ({
      kind: 'shape' as const,
      id: `template-shape-${index + 1}`,
      name: `Shape ${index + 1}`,
      shape: 'rect' as const,
      x: shape.x,
      y: shape.y,
      width: shape.w,
      height: shape.h,
      appearance: {
        opacity: 1,
        items: [
          {
            id: `template-fill-${index + 1}`,
            kind: 'fill' as const,
            paint: { type: 'solid' as const, color: shape.color },
            opacity: 1,
            blendMode: 'normal' as const,
            visible: true,
          },
        ],
      },
      visible: true,
      locked: false,
      layerId: doc.activeLayerId,
    })),
    {
      kind: 'text' as const,
      id: 'template-headline',
      name: 'Headline',
      text: headline,
      x: shapes[0]?.x ?? 40,
      y: (shapes[0]?.y ?? 40) + 24,
      fontSize: ILLUSTRATOR_TEXT_FONT_SIZE.templateHeadline,
      character: { fontFamily: 'Noto Sans' },
      appearance: {
        opacity: 1,
        items: [
          {
            id: 'template-text-fill',
            kind: 'fill' as const,
            paint: { type: 'solid' as const, color: '#1c1c1e' },
            opacity: 1,
            blendMode: 'normal' as const,
            visible: true,
          },
        ],
      },
      visible: true,
      locked: false,
      layerId: doc.activeLayerId,
    },
  ];
  return doc;
}

export function builtinTemplates(): TemplateDef[] {
  const defs: [string, string, string, string, string[]][] = [
    ['tpl-poster', 'Event poster', 'Print', 'print-a4', ['#1971c2', '#ffd43b', '#e03131']],
    ['tpl-flyer', 'Flyer', 'Print', 'print-letter', ['#2f9e44', '#ffffff', '#1c1c1e']],
    ['tpl-social', 'Social post', 'Web', 'art-square', ['#7048e8', '#f783ac', '#ffffff']],
    ['tpl-banner', 'Web banner', 'Web', 'web-1920', ['#0c4a6e', '#38bdf8', '#f8fafc']],
    [
      'tpl-app-icon',
      'App icon sheet',
      'Mobile',
      'mobile-iphone',
      ['#f08c00', '#1c1c1e', '#ffffff'],
    ],
    ['tpl-story', 'Story', 'Mobile', 'mobile-android', ['#e64980', '#ffd43b', '#1c1c1e']],
    ['tpl-title-safe', 'Title safe', 'Film & Video', 'film-hd', ['#111827', '#f9fafb', '#ef4444']],
    [
      'tpl-logo',
      'Logo sheet',
      'Art & Illustration',
      'art-square',
      ['#1c1c1e', '#ffffff', '#1971c2'],
    ],
  ];
  return defs.map(([id, name, category, presetId, colors]) => {
    const document = templateDocument(
      name,
      presetId,
      colors.map((color, index) => ({
        x: 40 + index * 30,
        y: 40 + index * 30,
        w: 220,
        h: 140,
        color,
      })),
      name,
    );
    const board = document.artboards[0];
    return {
      id,
      name,
      category,
      builtin: true,
      preview: {
        colors,
        aspect: board ? board.width / board.height : 4 / 3,
        label: `${category} · ${name}`,
      },
      document,
    };
  });
}
