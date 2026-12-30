import type { DocumentMacro } from './macros';
import { validateMacroName } from './validate-macro-name';
import { validateMacroStep } from './validate-macro-step';

export function createMacro(input: Partial<DocumentMacro> & { name: string }): DocumentMacro {
  const error = validateMacroName(input.name);
  if (error) throw new Error(error);
  const steps = (input.steps ?? []).filter(validateMacroStep);
  return {
    name: input.name,
    store: input.store ?? 'document',
    description: input.description ?? '',
    steps,
    button: input.button ?? null,
    keyboard: input.keyboard ?? null,
    signedBy: input.signedBy ?? null,
    relativeReferences: input.relativeReferences ?? false,
  };
}
