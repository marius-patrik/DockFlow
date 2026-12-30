import { defaultMetaballElement } from './default-metaball-element';
import type { MetaballOperator } from './evaluate-metaball';
import type { BlenderMetaball, BlenderMetaballElement } from './scene-types';

export function applyMetaballOperator(
  metaball: BlenderMetaball,
  operator: MetaballOperator,
): BlenderMetaball {
  const elements = metaball.elements.map((element) => ({ ...element }));
  const requireElement = (index: number): BlenderMetaballElement => {
    const element = elements[index];
    if (!element) throw new Error(`No metaball element at index ${index}`);
    return element;
  };
  switch (operator.type) {
    case 'addElement':
      elements.push(defaultMetaballElement(operator.elementType, operator.co ?? [0.8, 0, 0]));
      break;
    case 'deleteElement':
      requireElement(operator.elementIndex);
      if (elements.length === 1) throw new Error('A metaball keeps at least one element');
      elements.splice(operator.elementIndex, 1);
      break;
    case 'duplicateElement': {
      const source = requireElement(operator.elementIndex);
      elements.push({
        ...source,
        co: [source.co[0] + 0.5, source.co[1], source.co[2]],
      });
      break;
    }
    case 'setElementType': {
      const element = requireElement(operator.elementIndex);
      const fresh = defaultMetaballElement(operator.elementType, element.co);
      elements[operator.elementIndex] = {
        ...fresh,
        radius: element.radius,
        negative: element.negative,
      };
      break;
    }
    case 'moveElement':
      requireElement(operator.elementIndex).co = operator.co;
      break;
  }
  return { ...metaball, elements };
}
