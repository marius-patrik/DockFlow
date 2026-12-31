import type { FieldContext, FieldValue, SocketValue } from './geometry-node-catalogue';
import { isField } from './is-field';
import { isGeometry } from './is-geometry';

export function evalField(value: SocketValue | undefined, ctx: FieldContext): FieldValue {
  if (isField(value)) return value(ctx);
  if (isGeometry(value)) return 0;
  return value ?? 0;
}
