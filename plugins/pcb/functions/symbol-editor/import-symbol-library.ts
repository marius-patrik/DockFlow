import { parseSexpr } from '../parse-sexpr';
import { parseSymbolLibrary } from '../symbol-library';
import { editableFromDef } from './editable-from-def';
import type { EditableSymbol } from './symbol-editor-types';

export function importSymbolLibrary(text: string): EditableSymbol[] {
  return parseSymbolLibrary(parseSexpr(text)).map(editableFromDef);
}
