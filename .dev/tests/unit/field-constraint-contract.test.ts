import { describe, expect, test } from 'bun:test';
import { readFileSync } from 'node:fs';
import path from 'node:path';

const root = path.resolve(import.meta.dir, '../../..');
const read = (file: string) => readFileSync(path.join(root, file), 'utf8');
const field = read('packages/client/src/components/ui/field.tsx');

/**
 * #1867 foundation: the Field wrappers own the shrink contract.
 * Flex/grid children default to min-width:auto/min-height:auto, so
 * a flex-1 wrapper without min-w-0/min-h-0 refuses to shrink below
 * min-content and clips its neighbours. The contract lives on the
 * canonical wrappers, not as local patches at call sites.
 */
describe('field wrapper constraint contract', () => {
  test('FieldSet overrides the fieldset min-inline-size default', () => {
    expect(field).toContain("'flex min-w-0 flex-col gap-4");
  });

  test('FieldGroup and Field can shrink on both axes', () => {
    expect(field).toContain('flex w-full min-w-0 min-h-0 flex-col gap-5');
    expect(field).toContain("'group/field flex w-full min-w-0 min-h-0 gap-2");
  });

  test('FieldContent (flex-1 label column) carries min-w-0/min-h-0', () => {
    expect(field).toContain(
      "'group/field-content flex min-w-0 min-h-0 flex-1 flex-col gap-0.5 leading-ui'",
    );
  });

  test('FieldLabel can shrink inside a horizontal field', () => {
    expect(field).toContain("'group/field-label peer/field-label flex w-fit min-w-0 gap-2");
  });

  test('settings call site relies on the wrapper contract, no local patch', () => {
    const control = read('packages/client/src/components/settings/SettingFieldControl.tsx');
    expect(control).toContain('<FieldContent>');
  });
});
