import type { DocumentField } from './field-types';
import { parseFieldInstruction } from './parse-field-instruction';

/** Typst clause for export: live page counters, escaped result otherwise. */
export function fieldTypst(field: DocumentField): string {
  const { name } = parseFieldInstruction(field.instruction);
  if (name === 'PAGE') return '#context counter(page).display()';
  if (name === 'NUMPAGES') return '#context counter(page).final().first()';
  return `#text(${JSON.stringify(field.result)})`;
}
