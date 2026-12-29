import { describe, expect, test } from 'bun:test';
import {
  type AuditableElementLike,
  collectAuditedElements,
} from '../../../packages/client/src/lib/accessibility/collect-audited-elements';
import { a11yAudit } from '../../../packages/client/src/lib/measurement/a11y-audit';

interface FakeSpec {
  tag?: string;
  id?: string;
  text?: string;
  attrs?: Record<string, string>;
  width?: number;
  height?: number;
  disabled?: boolean;
  hidden?: boolean;
  labels?: string[];
  ariaHiddenAncestor?: boolean;
  labelledBy?: Record<string, string>;
}

function fake(spec: FakeSpec): AuditableElementLike {
  const attrs = spec.attrs ?? {};
  return {
    tagName: spec.tag ?? 'BUTTON',
    ...(spec.id !== undefined ? { id: spec.id } : {}),
    textContent: spec.text ?? '',
    ...(spec.disabled !== undefined ? { disabled: spec.disabled } : {}),
    ...(spec.hidden !== undefined ? { hidden: spec.hidden } : {}),
    ...(spec.labels !== undefined
      ? { labels: spec.labels.map((textContent) => ({ textContent })) }
      : {}),
    ownerDocument: {
      getElementById: (id) => {
        const labelled = spec.labelledBy?.[id];
        return labelled !== undefined ? { textContent: labelled } : null;
      },
    },
    getAttribute: (name) => attrs[name] ?? null,
    getBoundingClientRect: () => ({
      width: spec.width ?? 32,
      height: spec.height ?? 32,
    }),
    closest: (selector) =>
      spec.ariaHiddenAncestor && selector === '[aria-hidden="true"]' ? {} : null,
  };
}

const rootOf = (elements: AuditableElementLike[]) => ({
  querySelectorAll: () => elements,
});

describe('live a11y collection (UX §8, TODO row 43)', () => {
  test('names resolve aria-label, labelledby, label, title, then visible text', () => {
    const controls = collectAuditedElements(
      rootOf([
        fake({ id: 'a', text: 'Save', attrs: { 'aria-label': 'Save document' } }),
        fake({
          id: 'b',
          tag: 'INPUT',
          attrs: { 'aria-labelledby': 'lbl-b' },
          labelledBy: { 'lbl-b': 'Workspace name' },
        }),
        fake({ id: 'c', tag: 'INPUT', labels: ['Branch name'] }),
        fake({ id: 'd', attrs: { title: 'Close tab' } }),
        fake({ id: 'e', text: '  Open   file ' }),
      ]),
    );
    expect(controls.map((c) => [c.id, c.accessibleName])).toEqual([
      ['a', 'Save document'],
      ['b', 'Workspace name'],
      ['c', 'Branch name'],
      ['d', 'Close tab'],
      ['e', 'Open file'],
    ]);
    expect(a11yAudit(controls)).toEqual([]);
  });

  test('visible text feeds the voice-label rule on the live surface', () => {
    const controls = collectAuditedElements(
      rootOf([
        fake({ id: 'good', text: 'Save', attrs: { 'aria-label': 'Save document' } }),
        fake({ id: 'bad', text: 'Save', attrs: { 'aria-label': 'Persist document' } }),
        fake({
          id: 'field',
          tag: 'INPUT',
          labels: ['Branch name'],
          attrs: { 'aria-label': 'Git branch to check out' },
        }),
      ]),
    );
    expect(a11yAudit(controls).map((f) => [f.id, f.rule])).toEqual([
      ['bad', 'voice-label'],
      ['field', 'voice-label'],
    ]);
  });

  test('unrendered, disabled and aria-hidden controls are not scanned', () => {
    const controls = collectAuditedElements(
      rootOf([
        fake({ id: 'live', text: 'Open' }),
        fake({ id: 'off', text: 'Off', disabled: true }),
        fake({ id: 'gone', text: 'Gone', width: 0, height: 0 }),
        fake({ id: 'hidden-input', tag: 'INPUT', attrs: { type: 'hidden' } }),
        fake({ id: 'decor', text: 'Decor', ariaHiddenAncestor: true }),
        fake({ id: 'tiny', text: 'Tiny', width: 16, height: 16 }),
      ]),
    );
    expect(controls.map((c) => c.id)).toEqual(['live', 'tiny']);
    expect(a11yAudit(controls).map((f) => [f.id, f.rule])).toEqual([['tiny', 'target-size']]);
  });

  test('positive tabindex jumps scan order and the audit flags it', () => {
    const controls = collectAuditedElements(
      rootOf([
        fake({ id: 'first', text: 'First' }),
        fake({ id: 'jumper', text: 'Jumper', attrs: { tabindex: '1' } }),
        fake({ id: 'last', text: 'Last' }),
      ]),
    );
    expect(controls.map((c) => [c.id, c.scanOrder])).toEqual([
      ['first', 2],
      ['jumper', 1],
      ['last', 3],
    ]);
    expect(a11yAudit(controls).map((f) => [f.id, f.rule])).toEqual([['jumper', 'scan-order']]);
  });

  test('collected controls carry no invented contrast ratio', () => {
    const [control] = collectAuditedElements(rootOf([fake({ text: 'Open' })]));
    expect(control?.contrastRatio).toBeUndefined();
    expect(control && a11yAudit([control])).toEqual([]);
  });
});
