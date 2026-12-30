import { BUILTIN_SYMBOLS } from '../symbol-library';
import { editableFromDef } from './editable-from-def';
import type { EditableSymbol } from './symbol-editor-types';

export const builtinEditableSymbols = (): EditableSymbol[] => BUILTIN_SYMBOLS.map(editableFromDef);
