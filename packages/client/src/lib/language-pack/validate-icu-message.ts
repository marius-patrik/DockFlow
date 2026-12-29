/**
 * ICU message validation for pack install (plan §5): syntax, the plural
 * categories the locale actually uses, and argument-name inventory so a
 * pack string can be checked against the source catalogue's placeholders.
 * Form follows function.
 */

import { type IcuNode, parseIcuMessage } from './parse-icu-message';

export interface IcuValidation {
  ok: boolean;
  errors: string[];
  /** Argument names the message consumes, sorted. */
  arguments: string[];
}

function collect(nodes: IcuNode[], locale: string, errors: string[], args: Set<string>): void {
  for (const node of nodes) {
    if (node.kind === 'text' || node.kind === 'pound') continue;
    args.add(node.name);
    if (node.kind === 'plural' || node.kind === 'selectordinal') {
      const categories = new Intl.PluralRules(locale, {
        type: node.kind === 'plural' ? 'cardinal' : 'ordinal',
      }).resolvedOptions().pluralCategories;
      for (const option of node.options) {
        if (
          !option.selector.startsWith('=') &&
          !(categories as string[]).includes(option.selector)
        ) {
          errors.push(
            `"${option.selector}" is not a ${node.kind} category for ${locale} (${categories.join(', ')})`,
          );
        }
        collect(option.message, locale, errors, args);
      }
    }
    if (node.kind === 'select') {
      for (const option of node.options) collect(option.message, locale, errors, args);
    }
  }
}

/** Validate one ICU pattern for `locale`; never throws. */
export function validateIcuMessage(pattern: string, locale: string): IcuValidation {
  const errors: string[] = [];
  const args = new Set<string>();
  try {
    collect(parseIcuMessage(pattern), locale, errors, args);
  } catch (error) {
    errors.push(error instanceof Error ? error.message : String(error));
  }
  return { ok: errors.length === 0, errors, arguments: [...args].sort() };
}
