import type { CadDesign } from '../cad-types';
import { type CadLocale, type CadStateId, type CadTreeItem, GROUP_LABELS } from './accessibility';
import { altTextFor } from './alt-text-for';
import { formatCadCount } from './format-cad-count';
import { normalizeCadAccessibility } from './normalize-cad-accessibility';
import { stateDescriptor } from './state-descriptor';

/**
 * Browser tree + timeline as flat treeitems: groups at level 1, entries
 * at level 2 with position-in-set and colour-independent state text, so
 * `role="tree"` rendering and keyboard operation share one model.
 */
export function accessibleCadTree(design: CadDesign, locale: CadLocale): CadTreeItem[] {
  const state = normalizeCadAccessibility(design.accessibility);
  const items: CadTreeItem[] = [];
  const pushGroup = (
    id: string,
    label: string,
    children: Array<Omit<CadTreeItem, 'level' | 'posInSet' | 'setSize'>>,
  ) => {
    items.push({ id, label, kind: 'group', level: 1, posInSet: 1, setSize: 1 });
    children.forEach((child, index) => {
      items.push({ ...child, level: 2, posInSet: index + 1, setSize: children.length });
    });
  };
  pushGroup(
    'group:features',
    `${GROUP_LABELS.features[locale]} (${formatCadCount(design.features.length, 'feature', locale)})`,
    design.features.map((feature) => {
      const suppressed = 'suppressed' in feature && feature.suppressed === true;
      const hidden = 'visible' in feature && feature.visible === false;
      const stateId: CadStateId | undefined = suppressed
        ? 'suppressed'
        : hidden
          ? 'hidden'
          : undefined;
      return {
        id: `feature:${feature.id}`,
        label: feature.name,
        kind: 'feature' as const,
        ...(stateId ? { state: stateId, stateLabel: stateDescriptor(stateId).label[locale] } : {}),
      };
    }),
  );
  const components = design.components ?? [];
  if (components.length) {
    pushGroup(
      'group:components',
      `${GROUP_LABELS.components[locale]} (${formatCadCount(components.length, 'component', locale)})`,
      components.map((component) => ({
        id: `component:${component.id}`,
        label: component.name,
        kind: 'component' as const,
        altText: altTextFor(state, 'component', component.id, component.name),
        ...(component.suppressed
          ? {
              state: 'suppressed' as CadStateId,
              stateLabel: stateDescriptor('suppressed').label[locale],
            }
          : {}),
      })),
    );
  }
  const renders = design.renderGallery ?? [];
  if (renders.length) {
    pushGroup(
      'group:renders',
      GROUP_LABELS.renders[locale],
      renders.map((entry) => ({
        id: `render:${entry.id}`,
        label: entry.name,
        kind: 'render' as const,
        altText: altTextFor(state, 'render', entry.id, entry.name),
      })),
    );
  }
  return items;
}
