import type { AutofillPrompt, OpportunityField } from './autofill-prompt-for';

/** Bridge `autofill` command fields for an approved prompt (TODO row 65). */

export interface AutofillFieldSpec {
  selector?: string;
  autocomplete?: string;
  name?: string;
  type?: string;
  value: string;
}

function specFor(field: OpportunityField, value: string): AutofillFieldSpec {
  const spec: AutofillFieldSpec = { value };
  if (/^[\w-]+$/.test(field.id)) spec.selector = `#${field.id}`;
  if (field.autocomplete) spec.autocomplete = field.autocomplete;
  if (field.name) spec.name = field.name;
  if (field.type) spec.type = field.type;
  return spec;
}

/** Bridge `autofill` command fields for an approved prompt. */
export function autofillFieldSpecs(
  prompt: AutofillPrompt,
  username: string,
  password: string,
): AutofillFieldSpec[] {
  const specs: AutofillFieldSpec[] = [];
  if (prompt.usernameField && username) specs.push(specFor(prompt.usernameField, username));
  specs.push(specFor(prompt.passwordField, password));
  return specs;
}
