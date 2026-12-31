import type { Field, FieldContext, FieldValue } from './geometry-node-catalogue';

export const fieldOf = (fn: (ctx: FieldContext) => FieldValue): Field => fn;
