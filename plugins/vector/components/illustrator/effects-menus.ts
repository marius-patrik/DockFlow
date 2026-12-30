import { applyEffectToSelection } from '@/lib/illustrator/apply-effect-to-selection';
import { defaultBlend } from '@/lib/illustrator/default-blend';
import { defaultEnvelope } from '@/lib/illustrator/default-envelope';
import { defaultRepeat } from '@/lib/illustrator/default-repeat';
import { defaultEffect, EFFECT_CATALOG, EFFECT_LABELS } from '@/lib/illustrator/effect-catalog';
import { expandAppearance } from '@/lib/illustrator/evaluate';
import { makeBlend } from '@/lib/illustrator/make-blend';
import { makeEnvelope } from '@/lib/illustrator/make-envelope';
import { makeRepeat } from '@/lib/illustrator/make-repeat';
import type { VectorDocument, VectorNode } from '@/lib/illustrator/model';
import { releaseEnvelope } from '@/lib/illustrator/release-envelope';
import { reverseBlend } from '@/lib/illustrator/reverse-blend';
import type { ToolbarAction } from '@/lib/toolbar';

export interface EffectMenuContext {
  doc: VectorDocument;
  selection: VectorNode[];
  commit: (next: VectorDocument) => void;
  setSidebarTab: (tab: 'effects') => void;
  setStatus: (status: string) => void;
}

/** Object > Envelope/Blend/Repeat submenu items (parity §14). */
export function buildEnvelopeBlendRepeatMenuItems(ctx: EffectMenuContext): ToolbarAction[] {
  const { doc, selection, commit, setSidebarTab } = ctx;
  return [
    {
      id: 'illustrator.envelope-menu',
      label: 'Envelope Distort',
      submenu: [
        ...(['warp', 'mesh', 'top-object'] as const).map((mode) => ({
          id: `illustrator.envelope-make-${mode}`,
          label: `Make with ${mode === 'top-object' ? 'Top Object' : mode === 'warp' ? 'Warp' : 'Mesh'}`,
          onSelect: () => {
            if (selection.length >= (mode === 'top-object' ? 2 : 1)) {
              commit(
                makeEnvelope(
                  doc,
                  selection.map((n) => n.id),
                  defaultEnvelope(mode),
                ),
              );
              setSidebarTab('effects');
            }
          },
        })),
        {
          id: 'illustrator.envelope-release',
          label: 'Release',
          onSelect: () => {
            const group = selection.find((n) => n.kind === 'group' && n.envelope);
            if (group) commit(releaseEnvelope(doc, [group.id]));
          },
        },
        {
          id: 'illustrator.envelope-expand',
          label: 'Expand',
          onSelect: () => {
            if (selection.length)
              commit(
                expandAppearance(
                  doc,
                  selection.map((n) => n.id),
                ),
              );
          },
        },
      ],
    },
    {
      id: 'illustrator.blend-menu',
      label: 'Blend',
      submenu: [
        {
          id: 'illustrator.blend-make',
          label: 'Make',
          shortcut: 'mod+alt+b',
          onSelect: () => {
            if (selection.length >= 2) {
              commit(
                makeBlend(
                  doc,
                  selection.map((n) => n.id),
                  defaultBlend(),
                ),
              );
              setSidebarTab('effects');
            }
          },
        },
        {
          id: 'illustrator.blend-release',
          label: 'Release',
          shortcut: 'mod+alt+shift+b',
          onSelect: () => {
            const group = selection.find((n) => n.kind === 'group' && n.blend);
            if (group)
              commit({
                ...doc,
                nodes: doc.nodes.flatMap((n) =>
                  n.id === group.id && group.kind === 'group' ? group.children : [n],
                ),
              });
          },
        },
        {
          id: 'illustrator.blend-expand',
          label: 'Expand',
          onSelect: () => {
            if (selection.length)
              commit(
                expandAppearance(
                  doc,
                  selection.map((n) => n.id),
                ),
              );
          },
        },
        {
          id: 'illustrator.blend-reverse-spine',
          label: 'Reverse Spine',
          onSelect: () => {
            const group = selection.find((n) => n.kind === 'group' && n.blend);
            if (group) commit(reverseBlend(doc, group.id, 'spine'));
          },
        },
        {
          id: 'illustrator.blend-reverse-front-back',
          label: 'Reverse Front to Back',
          onSelect: () => {
            const group = selection.find((n) => n.kind === 'group' && n.blend);
            if (group) commit(reverseBlend(doc, group.id, 'front-to-back'));
          },
        },
        {
          id: 'illustrator.blend-options',
          label: 'Blend Options…',
          onSelect: () => setSidebarTab('effects'),
        },
      ],
    },
    {
      id: 'illustrator.repeat-menu',
      label: 'Repeat',
      submenu: (['radial', 'grid', 'mirror'] as const).map((mode) => ({
        id: `illustrator.repeat-${mode}`,
        label: `${mode.charAt(0).toUpperCase() + mode.slice(1)} Repeat`,
        onSelect: () => {
          if (selection.length) {
            commit(
              makeRepeat(
                doc,
                selection.map((n) => n.id),
                defaultRepeat(mode),
              ),
            );
            setSidebarTab('effects');
          }
        },
      })),
    },
  ];
}

/** Effect menu: the live-effect catalogue (parity §17). */
export function buildEffectMenuItem(ctx: EffectMenuContext): ToolbarAction {
  const { doc, selection, commit, setSidebarTab, setStatus } = ctx;
  return {
    id: 'illustrator.effect-menu',
    label: 'Effect',
    submenu: EFFECT_CATALOG.map((group) => ({
      id: `illustrator.effect-group-${group.group.toLowerCase().replace(/[^a-z]+/g, '-')}`,
      label: group.group,
      submenu: group.kinds.map((kind) => ({
        id: `illustrator.effect-${kind}`,
        label: EFFECT_LABELS[kind],
        onSelect: () => {
          if (selection.length) {
            commit(
              applyEffectToSelection(
                doc,
                selection.map((n) => n.id),
                defaultEffect(kind),
              ),
            );
            setSidebarTab('effects');
            setStatus(`Applied ${EFFECT_LABELS[kind]}`);
          } else {
            setStatus('Select artwork to apply an effect');
          }
        },
      })),
    })),
  };
}
