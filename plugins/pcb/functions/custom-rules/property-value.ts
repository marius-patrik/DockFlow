import type { RuleItem } from './custom-rules-types';

export function propertyValue(item: RuleItem, property: string): string | number {
  switch (property) {
    case 'Net':
      return item.net;
    case 'NetClass':
      return item.netClass;
    case 'Layer':
      return item.layer;
    case 'Type':
      return item.type;
    case 'Reference':
      return item.reference;
    case 'Value':
      return item.value;
    case 'Width':
      return item.widthMm;
    case 'Hole_Size':
      return item.holeMm;
    case 'Diameter':
      return item.diameterMm;
    default:
      return '';
  }
}
