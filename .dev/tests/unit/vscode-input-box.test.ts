import { describe, expect, test } from 'bun:test';
import {
  normalizeInputBoxButton,
  normalizeInputBoxOptions,
  normalizeValidationRule,
  planInputBox,
  validateInputBoxValue,
} from '@/lib/vscode-input-box';

describe('vscode extension input box', () => {
  test('normalise: defaults select the whole initial value', () => {
    const { options, refusals } = normalizeInputBoxOptions({ value: 'main', prompt: 'Branch' });
    expect(refusals).toEqual([]);
    expect(options.valueSelection).toEqual([0, 4]);
    expect(options.password).toBe(false);
    expect(options.ignoreFocusOut).toBe(false);
    expect(options.enabled).toBe(true);
    expect(options.buttons).toEqual([]);
    expect(options.validationRules).toEqual([]);
  });

  test('normalise: invalid options refused by name, valid rest kept', () => {
    const { options, refusals } = normalizeInputBoxOptions({
      title: '  ',
      value: 42,
      password: 'yes',
      placeHolder: 'Name',
    });
    expect(options.title).toBeUndefined();
    expect(options.value).toBe('');
    expect(options.password).toBe(false);
    expect(options.placeHolder).toBe('Name');
    expect(refusals.map((r) => r.code)).toEqual([
      'invalid-option',
      'invalid-option',
      'invalid-option',
    ]);
    expect(normalizeInputBoxOptions('nope').refusals[0]?.code).toBe('invalid-payload');
  });

  test('selection: out-of-bounds and reversed selections refused, whole value selected', () => {
    for (const valueSelection of [[0, 99], [3, 1], [-1, 2], [0.5, 2], [1]]) {
      const surface = planInputBox({ options: { value: 'abc', valueSelection } });
      expect(surface.valueSelection).toEqual([0, 3]);
      expect(surface.refusals.map((r) => r.code)).toEqual(['invalid-selection']);
    }
    const ok = planInputBox({ options: { value: 'a😀b', valueSelection: [1, 2] } });
    expect(ok.valueSelection).toEqual([1, 2]);
    expect(ok.refusals).toEqual([]);
  });

  test('steps: step/totalSteps must pair and stay in range', () => {
    const ok = planInputBox({ options: { step: 2, totalSteps: 3 } });
    expect(ok.options.step).toBe(2);
    expect(ok.options.totalSteps).toBe(3);
    for (const options of [
      { step: 1 },
      { totalSteps: 3 },
      { step: 4, totalSteps: 3 },
      { step: 0, totalSteps: 3 },
    ]) {
      const surface = planInputBox({ options });
      expect(surface.options.step).toBeUndefined();
      expect(surface.refusals.map((r) => r.code)).toEqual(['invalid-step']);
    }
  });

  test('buttons: back button, codicon unwrap, duplicates refused first-kept', () => {
    const back = normalizeInputBoxButton({ id: 'back', tooltip: 'Back', icon: '$(arrow-left)' });
    expect('button' in back && back.button.isBack).toBe(true);
    expect('button' in back && back.button.icon).toBe('arrow-left');
    const surface = planInputBox({
      options: {
        buttons: [
          { id: 'refresh', tooltip: 'Refresh' },
          { id: 'refresh', tooltip: 'Again' },
          { id: '' },
          { id: 'bad', icon: 'not an icon!' },
        ],
      },
    });
    expect(surface.options.buttons.map((b) => b.id)).toEqual(['refresh']);
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'duplicate-button-id',
      'invalid-button',
      'invalid-button',
    ]);
  });

  test('validation rules: malformed rules refused by name', () => {
    const codes = [
      normalizeValidationRule({ kind: 'nope' }),
      normalizeValidationRule({ kind: 'minLength' }),
      normalizeValidationRule({ kind: 'pattern', pattern: '(' }),
      normalizeValidationRule({ kind: 'oneOf', values: [] }),
      normalizeValidationRule({ kind: 'required', severity: 'fatal' }),
      normalizeValidationRule({ kind: 'required', message: ' ' }),
    ].map((r) => ('refusal' in r ? r.refusal.code : 'ok'));
    expect(codes).toEqual(Array(6).fill('invalid-validation-rule'));
  });

  test('validation: every rule kind, primary message is highest severity', () => {
    const { options } = normalizeInputBoxOptions({
      validationRules: [
        { kind: 'minLength', length: 3, message: 'too short', severity: 'warning' },
        { kind: 'pattern', pattern: '^[a-z]+$', message: 'lowercase only' },
        { kind: 'forbiddenPattern', pattern: 'bad', message: 'no bad', severity: 'info' },
        { kind: 'oneOf', values: ['alpha', 'beta'], message: 'pick one', severity: 'warning' },
      ],
    });
    const issues = validateInputBoxValue(options.validationRules, 'BAD1');
    expect(issues.map((i) => i.kind)).toEqual(['pattern', 'oneOf']);
    const surface = planInputBox({
      options: {
        value: 'x',
        validationRules: [
          { kind: 'minLength', length: 3, message: 'too short', severity: 'warning' },
          { kind: 'pattern', pattern: '^[0-9]+$', message: 'digits only' },
        ],
      },
    });
    expect(surface.validationIssues).toHaveLength(2);
    expect(surface.validationMessage?.message).toBe('digits only');
    expect(surface.canAccept).toBe(false);
    const required = planInputBox({
      options: { value: '   ', validationRules: [{ kind: 'required' }] },
    });
    expect(required.validationMessage?.message).toBe('A value is required');
  });

  test('accept: error validation blocks, warning/info allow, result resolves', () => {
    const blocked = planInputBox({
      options: { value: '', validationRules: [{ kind: 'required' }] },
      operations: [{ type: 'accept' }],
    });
    expect(blocked.state).toBe('open');
    expect(blocked.result).toBeNull();
    expect(blocked.refusals.map((r) => r.code)).toEqual(['validation-error']);

    const warned = planInputBox({
      options: {
        value: 'ab',
        validationRules: [{ kind: 'minLength', length: 3, severity: 'warning' }],
      },
      operations: [{ type: 'accept' }],
    });
    expect(warned.state).toBe('accepted');
    expect(warned.result).toBe('ab');
    expect(warned.canAccept).toBe(false);
  });

  test('setValue collapses selection to end and revalidates; hide cancels', () => {
    const surface = planInputBox({
      options: { value: 'old', validationRules: [{ kind: 'minLength', length: 3 }] },
      operations: [
        { type: 'setValue', value: 'x' },
        { type: 'setValue', value: 'new-name' },
        { type: 'setSelection', selection: [0, 3] },
      ],
    });
    expect(surface.value).toBe('new-name');
    expect(surface.valueSelection).toEqual([0, 3]);
    expect(surface.validationIssues).toEqual([]);

    const hidden = planInputBox({
      options: { value: 'x' },
      operations: [{ type: 'hide' }, { type: 'accept' }],
    });
    expect(hidden.state).toBe('cancelled');
    expect(hidden.result).toBeNull();
    expect(hidden.refusals.map((r) => r.code)).toEqual(['input-box-closed']);
  });

  test('focusOut cancels unless ignoreFocusOut', () => {
    const cancelled = planInputBox({ options: {}, operations: [{ type: 'focusOut' }] });
    expect(cancelled.state).toBe('cancelled');
    const kept = planInputBox({
      options: { ignoreFocusOut: true, value: 'x' },
      operations: [{ type: 'focusOut' }, { type: 'accept' }],
    });
    expect(kept.state).toBe('accepted');
    expect(kept.result).toBe('x');
  });

  test('password masks display per code point; placeHolder only when empty', () => {
    const surface = planInputBox({
      options: { value: 'a😀b', password: true, placeHolder: 'Secret' },
    });
    expect(surface.displayValue).toBe('•••');
    expect(surface.showPlaceHolder).toBe(false);
    const empty = planInputBox({ options: { placeHolder: 'Secret' } });
    expect(empty.showPlaceHolder).toBe(true);
    expect(empty.displayValue).toBe('');
  });

  test('disabled box refuses edits, buttons and accept; busy does not block', () => {
    const surface = planInputBox({
      options: { value: 'x', enabled: false, buttons: [{ id: 'refresh' }] },
      operations: [
        { type: 'setValue', value: 'y' },
        { type: 'triggerButton', id: 'refresh' },
        { type: 'accept' },
        { type: 'setEnabled', enabled: true },
        { type: 'setBusy', busy: true },
        { type: 'triggerButton', id: 'missing' },
        { type: 'triggerButton', id: 'refresh' },
        { type: 'accept' },
      ],
    });
    expect(surface.value).toBe('x');
    expect(surface.busy).toBe(true);
    expect(surface.triggeredButtonIds).toEqual(['refresh']);
    expect(surface.state).toBe('accepted');
    expect(surface.refusals.map((r) => r.code)).toEqual([
      'input-box-disabled',
      'input-box-disabled',
      'input-box-disabled',
      'unknown-button',
    ]);
  });

  test('value length cap refused by name, previous value kept', () => {
    const surface = planInputBox({
      options: { value: 'keep' },
      operations: [{ type: 'setValue', value: 'x'.repeat(10_001) }],
    });
    expect(surface.value).toBe('keep');
    expect(surface.refusals.map((r) => r.code)).toEqual(['value-too-long']);
  });
});
