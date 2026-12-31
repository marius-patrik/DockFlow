/**
 * VS Code extension Input Box (parity §1/§14, PLAN row 49).
 *
 * Pure engine for `window.showInputBox(options)` /
 * `window.createInputBox()`: raw option normalisation (fail-closed
 * by name), value/selection state, password masking projection,
 * declarative `validateInput` rules (a serialisable stand-in for the
 * extension callback, with VS Code's info/warning/error severities),
 * quick-input buttons (including the back button), step/totalSteps
 * multi-step titles, enabled/busy state, focus-out behaviour, and
 * accept/hide outcomes. Nothing is rendered and no extension is
 * dispatched to; wiring this into the live centred overlay (and
 * resolving the extension's promise) remains.
 */

export type InputBoxValidationSeverity = 'info' | 'warning' | 'error';

export type InputBoxValidationRuleKind =
  'required' | 'minLength' | 'maxLength' | 'pattern' | 'forbiddenPattern' | 'oneOf';

export interface InputBoxValidationRule {
  kind: InputBoxValidationRuleKind;
  /** Shown when the rule fails; defaults per kind when omitted. */
  message: string;
  severity: InputBoxValidationSeverity;
  /** Bound for minLength/maxLength, in code points. */
  length?: number | undefined;
  /** Regex source for pattern/forbiddenPattern. */
  pattern?: string | undefined;
  /** Allowed values for oneOf (exact match). */
  values?: string[] | undefined;
}

export interface InputBoxButton {
  /** Stable key for trigger operations; `back` is the back button. */
  id: string;
  tooltip?: string | undefined;
  /** Codicon name, e.g. `$(refresh)` or `refresh`; stored bare. */
  icon?: string | undefined;
  isBack: boolean;
}

export interface InputBoxOptions {
  title?: string | undefined;
  /** 1-based position in a multi-step flow; pairs with totalSteps. */
  step?: number | undefined;
  totalSteps?: number | undefined;
  value: string;
  /** Half-open [start, end) selection over `value`, in code points. */
  valueSelection: [number, number];
  prompt?: string | undefined;
  placeHolder?: string | undefined;
  password: boolean;
  ignoreFocusOut: boolean;
  enabled: boolean;
  busy: boolean;
  buttons: InputBoxButton[];
  validationRules: InputBoxValidationRule[];
}

export type InputBoxRefusalCode =
  | 'invalid-payload'
  | 'invalid-option'
  | 'invalid-selection'
  | 'invalid-step'
  | 'invalid-button'
  | 'duplicate-button-id'
  | 'invalid-validation-rule'
  | 'value-too-long'
  | 'unknown-button'
  | 'input-box-disabled'
  | 'validation-error'
  | 'input-box-closed'
  | 'too-many-operations';

export interface InputBoxRefusal {
  code: InputBoxRefusalCode;
  detail: string;
  id?: string | undefined;
}

export type InputBoxOperation =
  | { type: 'setValue'; value: string }
  | { type: 'setSelection'; selection: [number, number] }
  | { type: 'setEnabled'; enabled: boolean }
  | { type: 'setBusy'; busy: boolean }
  | { type: 'triggerButton'; id: string }
  | { type: 'focusOut' }
  | { type: 'accept' }
  | { type: 'hide' };

export interface InputBoxValidationIssue {
  kind: InputBoxValidationRuleKind;
  message: string;
  severity: InputBoxValidationSeverity;
}

export interface InputBoxSurface {
  options: InputBoxOptions;
  value: string;
  valueSelection: [number, number];
  /** What the field shows: masked per code point when password. */
  displayValue: string;
  /** True when the value is empty and a placeHolder would show. */
  showPlaceHolder: boolean;
  enabled: boolean;
  busy: boolean;
  /** Every failing validation rule, in rule order. */
  validationIssues: InputBoxValidationIssue[];
  /**
   * The single message the box displays: highest severity wins
   * (error > warning > info), ties keep rule order. Null when valid.
   */
  validationMessage: InputBoxValidationIssue | null;
  /** Open, enabled, and free of error-severity validation issues. */
  canAccept: boolean;
  state: 'open' | 'accepted' | 'cancelled';
  /** What `showInputBox` resolves with; null while open/cancelled. */
  result: string | null;
  /** Button ids triggered while open, in trigger order. */
  triggeredButtonIds: string[];
  refusals: InputBoxRefusal[];
}

export const MAX_INPUT_BOX_VALUE_LENGTH = 10_000;
export const MAX_INPUT_BOX_OPERATIONS = 10_000;
export const MAX_INPUT_BOX_BUTTONS = 32;
export const MAX_INPUT_BOX_VALIDATION_RULES = 64;

const SEVERITIES: readonly InputBoxValidationSeverity[] = ['info', 'warning', 'error'];
const RULE_KINDS: readonly InputBoxValidationRuleKind[] = [
  'required',
  'minLength',
  'maxLength',
  'pattern',
  'forbiddenPattern',
  'oneOf',
];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function codePointLength(value: string): number {
  return [...value].length;
}

function refusal(code: InputBoxRefusalCode, detail: string, id?: string): InputBoxRefusal {
  return id === undefined ? { code, detail } : { code, detail, id };
}

/** Optional non-blank string option; invalid values are refused. */
function optionalText(
  raw: Record<string, unknown>,
  key: string,
  refusals: InputBoxRefusal[],
): string | undefined {
  const value = raw[key];
  if (value === undefined) return undefined;
  if (typeof value !== 'string' || value.trim() === '') {
    refusals.push(refusal('invalid-option', `${key} must be a non-blank string`));
    return undefined;
  }
  return value;
}

function optionalBoolean(
  raw: Record<string, unknown>,
  key: string,
  fallback: boolean,
  refusals: InputBoxRefusal[],
): boolean {
  const value = raw[key];
  if (value === undefined) return fallback;
  if (typeof value !== 'boolean') {
    refusals.push(refusal('invalid-option', `${key} must be a boolean`));
    return fallback;
  }
  return value;
}

function normalizeSelection(
  raw: unknown,
  value: string,
  refusals: InputBoxRefusal[],
): [number, number] {
  const end = codePointLength(value);
  if (raw === undefined) return [0, end];
  if (
    !Array.isArray(raw) ||
    raw.length !== 2 ||
    !raw.every((n) => typeof n === 'number' && Number.isInteger(n))
  ) {
    refusals.push(
      refusal('invalid-selection', 'valueSelection must be a [start, end] pair of integers'),
    );
    return [0, end];
  }
  const [start, stop] = raw as [number, number];
  if (start < 0 || stop < start || stop > end) {
    refusals.push(
      refusal(
        'invalid-selection',
        `valueSelection [${start}, ${stop}] is outside the value (length ${end})`,
      ),
    );
    return [0, end];
  }
  return [start, stop];
}

function normalizeSteps(
  raw: Record<string, unknown>,
  refusals: InputBoxRefusal[],
): { step?: number; totalSteps?: number } {
  const { step, totalSteps } = raw;
  if (step === undefined && totalSteps === undefined) return {};
  if (
    typeof step !== 'number' ||
    typeof totalSteps !== 'number' ||
    !Number.isInteger(step) ||
    !Number.isInteger(totalSteps) ||
    totalSteps < 1 ||
    step < 1 ||
    step > totalSteps
  ) {
    refusals.push(
      refusal('invalid-step', 'step and totalSteps must be integers with 1 <= step <= totalSteps'),
    );
    return {};
  }
  return { step, totalSteps };
}

export function normalizeInputBoxButton(
  raw: unknown,
): { button: InputBoxButton } | { refusal: InputBoxRefusal } {
  if (!isRecord(raw)) {
    return { refusal: refusal('invalid-button', 'button must be an object') };
  }
  const { id, tooltip, icon } = raw;
  if (typeof id !== 'string' || id.trim() === '') {
    return { refusal: refusal('invalid-button', 'button id must be a non-blank string') };
  }
  if (tooltip !== undefined && (typeof tooltip !== 'string' || tooltip.trim() === '')) {
    return {
      refusal: refusal('invalid-button', 'button tooltip must be a non-blank string', id),
    };
  }
  let bareIcon: string | undefined;
  if (icon !== undefined) {
    if (typeof icon !== 'string' || icon.trim() === '') {
      return { refusal: refusal('invalid-button', 'button icon must be a non-blank string', id) };
    }
    const match = /^\$\(([a-z0-9-]+)\)$/.exec(icon.trim());
    bareIcon = match?.[1] ?? icon.trim();
    if (!/^[a-z0-9-]+$/.test(bareIcon)) {
      return {
        refusal: refusal('invalid-button', `button icon ${icon} is not a codicon name`, id),
      };
    }
  }
  return {
    button: {
      id,
      ...(tooltip === undefined ? {} : { tooltip }),
      ...(bareIcon === undefined ? {} : { icon: bareIcon }),
      isBack: id === 'back',
    },
  };
}

function normalizeButtons(raw: unknown, refusals: InputBoxRefusal[]): InputBoxButton[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    refusals.push(refusal('invalid-option', 'buttons must be an array'));
    return [];
  }
  if (raw.length > MAX_INPUT_BOX_BUTTONS) {
    refusals.push(
      refusal('invalid-option', `buttons exceeds the ${MAX_INPUT_BOX_BUTTONS}-button cap`),
    );
  }
  const buttons: InputBoxButton[] = [];
  const seen = new Set<string>();
  for (const entry of raw.slice(0, MAX_INPUT_BOX_BUTTONS)) {
    const normalized = normalizeInputBoxButton(entry);
    if ('refusal' in normalized) {
      refusals.push(normalized.refusal);
      continue;
    }
    if (seen.has(normalized.button.id)) {
      refusals.push(
        refusal(
          'duplicate-button-id',
          `button id ${normalized.button.id} is already present; first kept`,
          normalized.button.id,
        ),
      );
      continue;
    }
    seen.add(normalized.button.id);
    buttons.push(normalized.button);
  }
  return buttons;
}

const DEFAULT_RULE_MESSAGES: Record<InputBoxValidationRuleKind, string> = {
  required: 'A value is required',
  minLength: 'Value is too short',
  maxLength: 'Value is too long',
  pattern: 'Value does not match the required pattern',
  forbiddenPattern: 'Value matches a forbidden pattern',
  oneOf: 'Value is not one of the allowed values',
};

export function normalizeValidationRule(
  raw: unknown,
): { rule: InputBoxValidationRule } | { refusal: InputBoxRefusal } {
  if (!isRecord(raw)) {
    return { refusal: refusal('invalid-validation-rule', 'validation rule must be an object') };
  }
  const { kind, message, severity, length, pattern, values } = raw;
  if (typeof kind !== 'string' || !RULE_KINDS.includes(kind as InputBoxValidationRuleKind)) {
    return {
      refusal: refusal('invalid-validation-rule', `unknown validation rule kind ${String(kind)}`),
    };
  }
  const ruleKind = kind as InputBoxValidationRuleKind;
  if (
    severity !== undefined &&
    (typeof severity !== 'string' || !SEVERITIES.includes(severity as InputBoxValidationSeverity))
  ) {
    return {
      refusal: refusal(
        'invalid-validation-rule',
        `unknown validation severity ${String(severity)}`,
      ),
    };
  }
  if (message !== undefined && (typeof message !== 'string' || message.trim() === '')) {
    return {
      refusal: refusal('invalid-validation-rule', 'validation message must be a non-blank string'),
    };
  }
  const rule: InputBoxValidationRule = {
    kind: ruleKind,
    message: message ?? DEFAULT_RULE_MESSAGES[ruleKind],
    severity: (severity as InputBoxValidationSeverity | undefined) ?? 'error',
  };
  if (ruleKind === 'minLength' || ruleKind === 'maxLength') {
    if (typeof length !== 'number' || !Number.isInteger(length) || length < 0) {
      return {
        refusal: refusal(
          'invalid-validation-rule',
          `${ruleKind} requires a non-negative integer length`,
        ),
      };
    }
    rule.length = length;
  }
  if (ruleKind === 'pattern' || ruleKind === 'forbiddenPattern') {
    if (typeof pattern !== 'string' || pattern === '') {
      return {
        refusal: refusal('invalid-validation-rule', `${ruleKind} requires a pattern string`),
      };
    }
    try {
      new RegExp(pattern, 'u');
    } catch {
      return {
        refusal: refusal('invalid-validation-rule', `pattern ${pattern} is not a valid regex`),
      };
    }
    rule.pattern = pattern;
  }
  if (ruleKind === 'oneOf') {
    if (
      !Array.isArray(values) ||
      values.length === 0 ||
      !values.every((v) => typeof v === 'string')
    ) {
      return {
        refusal: refusal(
          'invalid-validation-rule',
          'oneOf requires a non-empty array of string values',
        ),
      };
    }
    rule.values = [...(values as string[])];
  }
  return { rule };
}

function normalizeValidationRules(
  raw: unknown,
  refusals: InputBoxRefusal[],
): InputBoxValidationRule[] {
  if (raw === undefined) return [];
  if (!Array.isArray(raw)) {
    refusals.push(refusal('invalid-option', 'validationRules must be an array'));
    return [];
  }
  if (raw.length > MAX_INPUT_BOX_VALIDATION_RULES) {
    refusals.push(
      refusal(
        'invalid-option',
        `validationRules exceeds the ${MAX_INPUT_BOX_VALIDATION_RULES}-rule cap`,
      ),
    );
  }
  const rules: InputBoxValidationRule[] = [];
  for (const entry of raw.slice(0, MAX_INPUT_BOX_VALIDATION_RULES)) {
    const normalized = normalizeValidationRule(entry);
    if ('refusal' in normalized) refusals.push(normalized.refusal);
    else rules.push(normalized.rule);
  }
  return rules;
}

export function normalizeInputBoxOptions(raw: unknown): {
  options: InputBoxOptions;
  refusals: InputBoxRefusal[];
} {
  const refusals: InputBoxRefusal[] = [];
  if (raw !== undefined && !isRecord(raw)) {
    refusals.push(refusal('invalid-payload', 'input box options must be an object'));
  }
  const record: Record<string, unknown> = isRecord(raw) ? raw : {};
  let value = '';
  if (record.value !== undefined) {
    if (typeof record.value !== 'string') {
      refusals.push(refusal('invalid-option', 'value must be a string'));
    } else if (codePointLength(record.value) > MAX_INPUT_BOX_VALUE_LENGTH) {
      refusals.push(
        refusal('value-too-long', `value exceeds ${MAX_INPUT_BOX_VALUE_LENGTH} code points`),
      );
    } else {
      value = record.value;
    }
  }
  const title = optionalText(record, 'title', refusals);
  const prompt = optionalText(record, 'prompt', refusals);
  const placeHolder = optionalText(record, 'placeHolder', refusals);
  const options: InputBoxOptions = {
    ...(title === undefined ? {} : { title }),
    ...normalizeSteps(record, refusals),
    value,
    valueSelection: normalizeSelection(record.valueSelection, value, refusals),
    ...(prompt === undefined ? {} : { prompt }),
    ...(placeHolder === undefined ? {} : { placeHolder }),
    password: optionalBoolean(record, 'password', false, refusals),
    ignoreFocusOut: optionalBoolean(record, 'ignoreFocusOut', false, refusals),
    enabled: optionalBoolean(record, 'enabled', true, refusals),
    busy: optionalBoolean(record, 'busy', false, refusals),
    buttons: normalizeButtons(record.buttons, refusals),
    validationRules: normalizeValidationRules(record.validationRules, refusals),
  };
  return { options, refusals };
}

function ruleFails(rule: InputBoxValidationRule, value: string): boolean {
  switch (rule.kind) {
    case 'required':
      return value.trim() === '';
    case 'minLength':
      return codePointLength(value) < (rule.length ?? 0);
    case 'maxLength':
      return codePointLength(value) > (rule.length ?? 0);
    case 'pattern':
      return !new RegExp(rule.pattern ?? '', 'u').test(value);
    case 'forbiddenPattern':
      return new RegExp(rule.pattern ?? '', 'u').test(value);
    case 'oneOf':
      return !(rule.values ?? []).includes(value);
  }
}

export function validateInputBoxValue(
  rules: readonly InputBoxValidationRule[],
  value: string,
): InputBoxValidationIssue[] {
  return rules
    .filter((rule) => ruleFails(rule, value))
    .map((rule) => ({ kind: rule.kind, message: rule.message, severity: rule.severity }));
}

const SEVERITY_RANK: Record<InputBoxValidationSeverity, number> = {
  info: 0,
  warning: 1,
  error: 2,
};

function primaryIssue(issues: InputBoxValidationIssue[]): InputBoxValidationIssue | null {
  let best: InputBoxValidationIssue | null = null;
  for (const issue of issues) {
    if (best === null || SEVERITY_RANK[issue.severity] > SEVERITY_RANK[best.severity]) {
      best = issue;
    }
  }
  return best;
}

interface InputBoxState {
  value: string;
  selection: [number, number];
  enabled: boolean;
  busy: boolean;
  state: InputBoxSurface['state'];
  result: string | null;
  triggeredButtonIds: string[];
}

function applyOperation(
  box: InputBoxState,
  options: InputBoxOptions,
  operation: InputBoxOperation,
  refusals: InputBoxRefusal[],
): void {
  if (box.state !== 'open') {
    refusals.push(
      refusal('input-box-closed', `${operation.type} refused: the input box is ${box.state}`),
    );
    return;
  }
  switch (operation.type) {
    case 'setValue': {
      if (!box.enabled) {
        refusals.push(refusal('input-box-disabled', 'setValue refused: the input box is disabled'));
      } else if (codePointLength(operation.value) > MAX_INPUT_BOX_VALUE_LENGTH) {
        refusals.push(
          refusal('value-too-long', `value exceeds ${MAX_INPUT_BOX_VALUE_LENGTH} code points`),
        );
      } else {
        box.value = operation.value;
        const end = codePointLength(box.value);
        box.selection = [end, end];
      }
      break;
    }
    case 'setSelection': {
      const before = refusals.length;
      box.selection = normalizeSelection(operation.selection, box.value, refusals);
      if (refusals.length > before) box.selection = [0, codePointLength(box.value)];
      break;
    }
    case 'setEnabled':
      box.enabled = operation.enabled;
      break;
    case 'setBusy':
      box.busy = operation.busy;
      break;
    case 'triggerButton': {
      if (!box.enabled) {
        refusals.push(
          refusal(
            'input-box-disabled',
            'triggerButton refused: the input box is disabled',
            operation.id,
          ),
        );
      } else if (!options.buttons.some((button) => button.id === operation.id)) {
        refusals.push(refusal('unknown-button', `no button with id ${operation.id}`, operation.id));
      } else {
        box.triggeredButtonIds.push(operation.id);
      }
      break;
    }
    case 'focusOut':
      if (!options.ignoreFocusOut) box.state = 'cancelled';
      break;
    case 'accept': {
      const blocking = validateInputBoxValue(options.validationRules, box.value).find(
        (issue) => issue.severity === 'error',
      );
      if (!box.enabled) {
        refusals.push(refusal('input-box-disabled', 'accept refused: the input box is disabled'));
      } else if (blocking) {
        refusals.push(refusal('validation-error', `accept refused: ${blocking.message}`));
      } else {
        box.state = 'accepted';
        box.result = box.value;
      }
      break;
    }
    case 'hide':
      box.state = 'cancelled';
      break;
  }
}

export function planInputBox(input: {
  options?: unknown;
  operations?: readonly InputBoxOperation[] | undefined;
}): InputBoxSurface {
  const { options, refusals } = normalizeInputBoxOptions(input.options);
  const box: InputBoxState = {
    value: options.value,
    selection: options.valueSelection,
    enabled: options.enabled,
    busy: options.busy,
    state: 'open',
    result: null,
    triggeredButtonIds: [],
  };
  const operations = input.operations ?? [];
  if (operations.length > MAX_INPUT_BOX_OPERATIONS) {
    refusals.push(
      refusal('too-many-operations', `operations exceeds the ${MAX_INPUT_BOX_OPERATIONS} cap`),
    );
  }
  for (const operation of operations.slice(0, MAX_INPUT_BOX_OPERATIONS)) {
    applyOperation(box, options, operation, refusals);
  }
  const validationIssues = validateInputBoxValue(options.validationRules, box.value);
  return {
    options,
    value: box.value,
    valueSelection: box.selection,
    displayValue: options.password ? '•'.repeat(codePointLength(box.value)) : box.value,
    showPlaceHolder: box.value === '' && options.placeHolder !== undefined,
    enabled: box.enabled,
    busy: box.busy,
    validationIssues,
    validationMessage: primaryIssue(validationIssues),
    canAccept:
      box.state === 'open' &&
      box.enabled &&
      !validationIssues.some((issue) => issue.severity === 'error'),
    state: box.state,
    result: box.result,
    triggeredButtonIds: box.triggeredButtonIds,
    refusals,
  };
}
