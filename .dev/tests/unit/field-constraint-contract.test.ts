import { describe, expect, test } from 'bun:test';
import { createElement } from 'react';
import { renderToString } from 'react-dom/server';
import {
  Field,
  FieldContent,
  FieldGroup,
  FieldLabel,
  FieldSet,
} from '../../../packages/lib/src/components/ui/field';

/**
 * #1867 foundation: the Field wrappers own the shrink contract.
 * Flex/grid children default to min-width:auto/min-height:auto, so
 * a flex-1 wrapper without min-w-0/min-h-0 refuses to shrink below
 * min-content and clips its neighbours. Asserted on rendered
 * output from the canonical lib implementation, not source text.
 */
describe('field wrapper constraint contract', () => {
  test('FieldSet overrides the fieldset min-inline-size default', () => {
    const html = renderToString(createElement(FieldSet, null, 'x'));
    expect(html).toContain('data-slot="field-set"');
    expect(html).toContain('flex min-w-0 flex-col gap-4');
  });

  test('FieldGroup and Field can shrink on both axes', () => {
    const group = renderToString(createElement(FieldGroup, null, 'x'));
    expect(group).toContain('flex w-full min-w-0 min-h-0 flex-col gap-5');
    const field = renderToString(createElement(Field, null, 'x'));
    expect(field).toContain('group/field flex w-full min-w-0 min-h-0 gap-2');
  });

  test('FieldContent (flex-1 label column) carries min-w-0/min-h-0', () => {
    const html = renderToString(createElement(FieldContent, null, 'x'));
    expect(html).toContain(
      'group/field-content flex min-w-0 min-h-0 flex-1 flex-col gap-0.5 leading-ui',
    );
  });

  test('FieldLabel can shrink inside a horizontal field', () => {
    const html = renderToString(createElement(FieldLabel, null, 'x'));
    expect(html).toContain('group/field-label peer/field-label flex w-fit min-w-0 gap-2');
  });
});
