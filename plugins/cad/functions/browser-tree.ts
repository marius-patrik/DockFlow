import type { CadDesign } from '../cad-types';
import type { CadBrowserNode } from './viewport-interaction';

export function browserTree(design: CadDesign): CadBrowserNode {
  const components = design.components ?? [];
  const componentNode = (id: string): CadBrowserNode => {
    const component = components.find((c) => c.id === id);
    return {
      id,
      kind: 'component',
      label: component?.name ?? id,
      suppressed: Boolean(component?.suppressed),
      children: components.filter((c) => c.parentId === id).map((c) => componentNode(c.id)),
    };
  };
  const sketches = design.features.filter((feature) => feature.kind === 'sketch');
  const solids = design.features.filter((feature) => feature.kind !== 'sketch');
  return {
    id: '__root__',
    kind: 'root',
    label: design.documentMeta?.partNumber || 'Design',
    suppressed: false,
    children: [
      {
        id: '__components__',
        kind: 'component',
        label: 'Components',
        suppressed: false,
        children: components.filter((c) => !c.parentId).map((c) => componentNode(c.id)),
      },
      {
        id: '__bodies__',
        kind: 'body',
        label: 'Bodies',
        suppressed: false,
        children: solids.map((feature) => ({
          id: feature.id,
          kind: 'body' as const,
          label: feature.name,
          suppressed: Boolean('suppressed' in feature && feature.suppressed),
          children: [],
        })),
      },
      {
        id: '__sketches__',
        kind: 'sketch',
        label: 'Sketches',
        suppressed: false,
        children: sketches.map((feature) => ({
          id: feature.id,
          kind: 'sketch' as const,
          label: feature.name,
          suppressed: feature.visible === false,
          children: [],
        })),
      },
      {
        id: '__origins__',
        kind: 'origin',
        label: 'Origins',
        suppressed: false,
        children: ['XY', 'XZ', 'YZ'].map((plane) => ({
          id: `origin:${plane}`,
          kind: 'origin' as const,
          label: `${plane} plane`,
          suppressed: false,
          children: [],
        })),
      },
      {
        id: '__joints__',
        kind: 'joint',
        label: 'Joints',
        suppressed: false,
        children: (design.joints ?? []).map((joint) => ({
          id: joint.id,
          kind: 'joint' as const,
          label: joint.name,
          suppressed: false,
          children: [],
        })),
      },
      {
        id: '__features__',
        kind: 'feature',
        label: 'Features',
        suppressed: false,
        children: design.features.map((feature) => ({
          id: feature.id,
          kind: 'feature' as const,
          label: feature.name,
          suppressed: Boolean('suppressed' in feature && feature.suppressed),
          children: [],
        })),
      },
    ],
  };
}
