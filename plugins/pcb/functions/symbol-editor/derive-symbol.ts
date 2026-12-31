import type { PartialUndefined } from '@dockflow/lib/omit-undefined';
import { defaultFields } from './default-fields';
import type { EditableSymbol } from './symbol-editor-types';

/** Derived symbol: inherits parent pins/graphics, overrides identity/fields. */
export function deriveSymbol(
  parent: EditableSymbol,
  name: string,
  overrides: PartialUndefined<
    Pick<
      EditableSymbol,
      'description' | 'keywords' | 'datasheet' | 'footprint' | 'footprintFilters'
    >
  > = {},
): EditableSymbol {
  const library = parent.libId.includes(':') ? parent.libId.split(':')[0] : 'User';
  const definedOverrides = Object.fromEntries(
    Object.entries(overrides).filter(([, value]) => value !== undefined),
  );
  return {
    ...structuredClone(parent),
    libId: `${library}:${name}`,
    name,
    extends: parent.libId,
    pins: [],
    graphics: [],
    ...definedOverrides,
    fields: defaultFields({
      name,
      referencePrefix: parent.referencePrefix,
      footprint: overrides.footprint ?? parent.footprint,
      datasheet: overrides.datasheet ?? parent.datasheet,
      description: overrides.description ?? parent.description,
    }),
  };
}
