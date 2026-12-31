import { defaultFields } from './default-fields';
import type { EditableSymbol, EditorGraphic } from './symbol-editor-types';

export function finishSymbol(
  partial: Omit<EditableSymbol, 'fields' | 'graphics'> & { graphics?: EditorGraphic[] },
): EditableSymbol {
  return {
    ...partial,
    graphics: partial.graphics ?? [],
    fields: defaultFields(partial),
  };
}
