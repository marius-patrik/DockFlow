import type { CadDesign } from '../cad-types';
import type { CadBrowserOp } from './viewport-interaction';

export function applyBrowserOp(
  design: CadDesign,
  op: CadBrowserOp,
): { design: CadDesign; hiddenIds: string[] } {
  const next: CadDesign = {
    ...design,
    features: design.features.map((feature) => ({ ...feature })),
    components: (design.components ?? []).map((component) => ({ ...component })),
    joints: (design.joints ?? []).map((joint) => ({ ...joint })),
  };
  if (op.op === 'rename') {
    const name = op.name.trim().slice(0, 120);
    if (name) {
      for (const list of [next.features, next.components ?? [], next.joints ?? []]) {
        const item = list.find((entry) => entry.id === op.id);
        if (item) item.name = name;
      }
    }
    return { design: next, hiddenIds: [] };
  }
  if (op.op === 'reorder') {
    const move = <T extends { id: string }>(list: T[]): boolean => {
      const index = list.findIndex((entry) => entry.id === op.id);
      const target = op.direction === 'earlier' ? index - 1 : index + 1;
      if (index < 0 || target < 0 || target >= list.length) return false;
      const [item] = list.splice(index, 1);
      if (item) list.splice(target, 0, item);
      return true;
    };
    if (!move(next.features)) move(next.components ?? []);
    return { design: next, hiddenIds: [] };
  }
  if (op.op === 'suppress') {
    const feature = next.features.find((entry) => entry.id === op.id);
    if (feature && feature.kind !== 'sketch') {
      (feature as { suppressed?: boolean }).suppressed = op.suppressed;
    } else if (feature?.kind === 'sketch') {
      feature.visible = !op.suppressed;
    }
    const component = (next.components ?? []).find((entry) => entry.id === op.id);
    if (component) component.suppressed = op.suppressed;
    return { design: next, hiddenIds: [] };
  }
  const allIds = [
    ...next.features.map((feature) => feature.id),
    ...(next.components ?? []).map((component) => component.id),
    ...(next.joints ?? []).map((joint) => joint.id),
  ];
  return { design: next, hiddenIds: allIds.filter((id) => id !== op.id) };
}
