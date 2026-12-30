import { LEGACY_FORM_FIELDS } from './content-controls';

export function isLegacyFormField(instruction: string): boolean {
  const name = instruction.trim().replace(/^\{+/, '').trim().split(/\s+/)[0]?.toUpperCase() ?? '';
  return (LEGACY_FORM_FIELDS as readonly string[]).includes(name);
}
