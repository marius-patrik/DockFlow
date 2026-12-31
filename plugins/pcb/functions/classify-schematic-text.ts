import { type SchematicTextKind, SPICE_DIRECTIVES } from './schematic-directives';

/** SPICE directives and net directives are distinct kinds, never conflated. */
export function classifySchematicText(text: string): SchematicTextKind {
  const trimmed = text.trim();
  if (/^netclass\s*[:=]/i.test(trimmed)) return 'netclass';
  const spice = /^\.([a-z]+)\b/i.exec(trimmed);
  if (spice && SPICE_DIRECTIVES.has((spice[1] as string).toLowerCase())) return 'spice';
  return 'text';
}
