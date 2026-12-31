import { clamp } from './evaluate-point-cloud-clamp';
import { defaultAttributeValue } from './evaluate-point-cloud-default-attribute-value';
import { hex } from './evaluate-point-cloud-hex';
import type { PointAttributeType, PointAttributeValue, Vec3 } from './scene-types';

export function normalizeAttributeValue(
  type: PointAttributeType,
  value: PointAttributeValue | undefined,
): PointAttributeValue {
  if (value === undefined) return defaultAttributeValue(type);
  switch (type) {
    case 'float':
      return typeof value === 'number' ? clamp(value, -1e9, 1e9) : 0;
    case 'int':
      return typeof value === 'number' ? Math.round(clamp(value, -1e9, 1e9)) : 0;
    case 'bool':
      return value === true;
    case 'vector':
      return Array.isArray(value)
        ? (value.map((axis) => clamp(axis, -1e9, 1e9)) as Vec3)
        : [0, 0, 0];
    case 'color':
      return typeof value === 'string' ? hex(value, '#ffffff') : '#ffffff';
  }
}
