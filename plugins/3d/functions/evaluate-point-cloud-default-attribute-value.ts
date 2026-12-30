import type { PointAttributeType, PointAttributeValue } from './scene-types';

export function defaultAttributeValue(type: PointAttributeType): PointAttributeValue {
  switch (type) {
    case 'bool':
      return false;
    case 'vector':
      return [0, 0, 0];
    case 'color':
      return '#ffffff';
    default:
      return 0;
  }
}
