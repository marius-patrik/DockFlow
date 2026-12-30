import type { BlenderDriver, BlenderSceneDocument } from '../scene-types';
import { evaluateExpression } from './evaluate-expression';
import { objectValue } from './object-value';

export function driverValue(
  document: BlenderSceneDocument,
  driver: BlenderDriver,
  frame: number,
): number {
  const values = driver.variables.map((variable) => {
    if (variable.type === 'distance') {
      const a = document.objects.find((o) => o.id === variable.objectId)?.transform.position ?? [
        0, 0, 0,
      ];
      const b = document.objects.find((o) => o.id === variable.targetObjectId)?.transform
        .position ?? [0, 0, 0];
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    if (variable.type === 'rotationalDifference') {
      const a = document.objects.find((o) => o.id === variable.objectId)?.transform.rotation ?? [
        0, 0, 0,
      ];
      const b = document.objects.find((o) => o.id === variable.targetObjectId)?.transform
        .rotation ?? [0, 0, 0];
      return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]);
    }
    if (variable.type === 'contextProperty' && variable.dataPath === 'frame') return frame;
    const path = variable.dataPath.startsWith('objects.')
      ? variable.dataPath
      : `objects.${variable.objectId ?? ''}.${variable.dataPath}`;
    return objectValue(document, path, variable.arrayIndex);
  });
  const vars: Record<string, number> = { frame };
  driver.variables.forEach((variable, i) => {
    vars[variable.name] = values[i] ?? 0;
  });
  switch (driver.type) {
    case 'averaged':
      return values.length ? values.reduce((a, b) => a + b, 0) / values.length : 0;
    case 'sum':
      return values.reduce((a, b) => a + b, 0);
    case 'min':
      return values.length ? Math.min(...values) : 0;
    case 'max':
      return values.length ? Math.max(...values) : 0;
    default:
      return evaluateExpression(driver.expression || '0', vars);
  }
}
