import { describe, expect, test } from 'bun:test';
import {
  buildExtensionSettingsUi,
  canWriteExtensionSetting,
  parseExtensionConfiguration,
  planExtensionBadges,
  planExtensionNotifications,
  planExtensionSettingsSurface,
  resolveExtensionSettings,
  validateExtensionSettingValue,
} from '../../../packages/client/src/lib/vscode-extension-settings';

function prop<T>(byKey: Map<string, T>, key: string): T {
  const value = byKey.get(key);
  if (value === undefined) throw new Error(`missing property ${key}`);
  return value;
}

const configuration = [
  {
    title: 'Acme',
    order: 2,
    properties: {
      'acme.enabled': { type: 'boolean', default: true, description: 'Enable Acme' },
      'acme.mode': {
        type: 'string',
        default: 'fast',
        enum: ['fast', 'slow'],
        enumDescriptions: ['Quick pass', 'Thorough pass'],
        scope: 'resource',
      },
      'acme.limit': { type: 'integer', default: 10, minimum: 1, maximum: 100, scope: 'window' },
      'acme.tags': { type: 'array', default: [], items: { type: 'string' } },
      'acme.token': { type: 'string', default: '', scope: 'application' },
      'acme.lang': { type: 'string', default: 'en', scope: 'language-overridable' },
    },
  },
];

describe('VS Code extension settings UI integration (PLAN row 49)', () => {
  test('parses sections, derives controls, sorts by order then key', () => {
    const { sections, issues } = parseExtensionConfiguration('acme.tools', configuration);
    expect(issues).toEqual([]);
    const properties = sections[0]?.properties ?? [];
    expect(properties.map((p) => p.key)).toEqual([
      'acme.enabled',
      'acme.lang',
      'acme.limit',
      'acme.mode',
      'acme.tags',
      'acme.token',
    ]);
    const control = Object.fromEntries(properties.map((p) => [p.key, p.control]));
    expect(control['acme.enabled']).toBe('checkbox');
    expect(control['acme.mode']).toBe('dropdown');
    expect(control['acme.limit']).toBe('number');
    expect(control['acme.tags']).toBe('list');
    expect(control['acme.token']).toBe('text');
    expect(properties.find((p) => p.key === 'acme.enabled')?.scope).toBe('window');
  });

  test('malformed contributions are named, valid siblings survive', () => {
    const { sections, issues } = parseExtensionConfiguration('acme.tools', [
      {
        title: 'Bad',
        properties: {
          'acme.ok': { type: 'boolean', default: false },
          'not a key!': { type: 'boolean', default: false },
          'acme.badType': { type: 'widget', default: 1 },
          'acme.badScope': { type: 'string', default: 'x', scope: 'galaxy' },
          'acme.badDefault': { type: 'string', default: 'z', enum: ['a', 'b'] },
          'acme.badRange': { type: 'number', default: 5, minimum: 10, maximum: 1 },
          'acme.badPattern': { type: 'string', default: 'x', pattern: '(' },
          'acme.badEnumDesc': {
            type: 'string',
            default: 'a',
            enum: ['a', 'b'],
            enumDescriptions: ['only one'],
          },
        },
      },
      { title: 'Dup', properties: { 'acme.ok': { type: 'boolean', default: true } } },
      { title: 'NoProps' },
    ]);
    expect(sections.flatMap((s) => s.properties.map((p) => p.key))).toEqual(['acme.ok']);
    expect(issues.map((i) => i.code)).toEqual([
      'invalid-property-key',
      'invalid-type',
      'invalid-scope',
      'default-not-in-enum',
      'invalid-range',
      'invalid-pattern',
      'enum-description-mismatch',
      'duplicate-property',
      'invalid-section',
    ]);
    expect(parseExtensionConfiguration('nope', configuration).issues[0]?.code).toBe(
      'invalid-extension-id',
    );
  });

  test('value validation names type, enum, range, pattern, length, items', () => {
    const { sections } = parseExtensionConfiguration('acme.tools', {
      title: 'A',
      properties: {
        'acme.limit': { type: 'integer', default: 10, minimum: 1, maximum: 100 },
        'acme.mode': { type: 'string', default: 'fast', enum: ['fast', 'slow'] },
        'acme.code': { type: 'string', default: 'ab', pattern: '^[a-z]+$', maxLength: 3 },
        'acme.tags': { type: 'array', default: [], items: { type: 'string' } },
      },
    });
    const byKey = new Map(sections[0]?.properties.map((p) => [p.key, p]));
    const codes = (key: string, value: unknown) =>
      validateExtensionSettingValue(prop(byKey, key), value).map((i) => i.code);
    expect(codes('acme.limit', 50)).toEqual([]);
    expect(codes('acme.limit', 1.5)).toEqual(['value-type-mismatch']);
    expect(codes('acme.limit', 101)).toEqual(['value-out-of-range']);
    expect(codes('acme.mode', 'medium')).toEqual(['value-not-in-enum']);
    expect(codes('acme.code', 'AB')).toEqual(['value-pattern-mismatch']);
    expect(codes('acme.code', 'abcd')).toEqual(['value-length']);
    expect(codes('acme.tags', ['ok', 3])).toEqual(['value-type-mismatch']);
  });

  test('scope rules gate which layers may write', () => {
    const { sections } = parseExtensionConfiguration('acme.tools', configuration);
    const byKey = new Map(sections[0]?.properties.map((p) => [p.key, p]));
    expect(canWriteExtensionSetting(prop(byKey, 'acme.token'), 'user').allowed).toBe(true);
    expect(canWriteExtensionSetting(prop(byKey, 'acme.token'), 'workspace').allowed).toBe(false);
    expect(canWriteExtensionSetting(prop(byKey, 'acme.limit'), 'folder').allowed).toBe(false);
    expect(canWriteExtensionSetting(prop(byKey, 'acme.mode'), 'folder').allowed).toBe(true);
    expect(canWriteExtensionSetting(prop(byKey, 'acme.mode'), 'language').allowed).toBe(false);
    expect(canWriteExtensionSetting(prop(byKey, 'acme.lang'), 'language').allowed).toBe(true);
  });

  test('resolution: precedence, inspect, bad layers named and excluded', () => {
    const { sections } = parseExtensionConfiguration('acme.tools', configuration);
    const properties = sections.flatMap((s) => s.properties);
    const { resolved, issues } = resolveExtensionSettings(properties, {
      user: { 'acme.mode': 'slow', 'acme.token': 'secret', 'acme.unknown': 1 },
      workspace: { 'acme.mode': 'fast', 'acme.token': 'override-attempt', 'acme.limit': 999 },
      folder: { 'acme.mode': 'slow' },
      language: { 'acme.lang': 'cs', 'acme.mode': 'fast' },
    });
    const byKey = new Map(resolved.map((r) => [r.key, r]));
    expect(byKey.get('acme.mode')).toMatchObject({
      value: 'slow',
      source: 'folder',
      modified: true,
    });
    expect(byKey.get('acme.mode')?.inspect).toEqual({
      default: 'fast',
      user: 'slow',
      workspace: 'fast',
      folder: 'slow',
    });
    expect(byKey.get('acme.token')).toMatchObject({ value: 'secret', source: 'user' });
    expect(byKey.get('acme.limit')).toMatchObject({
      value: 10,
      source: 'default',
      modified: false,
    });
    expect(byKey.get('acme.lang')).toMatchObject({ value: 'cs', source: 'language' });
    expect(issues.map((i) => i.code)).toEqual([
      'unknown-setting-key',
      'scope-forbids-layer',
      'value-out-of-range',
      'scope-forbids-layer',
    ]);
  });

  test('settings UI search: @ext, @modified, plain text', () => {
    const extensions = [
      { id: 'acme.tools', displayName: 'Acme Tools', configuration },
      {
        id: 'beta.lint',
        configuration: {
          title: 'Beta',
          properties: {
            'beta.level': { type: 'string', default: 'warn', enum: ['warn', 'error'] },
          },
        },
      },
    ];
    const layers = { user: { 'acme.enabled': false } };
    const all = buildExtensionSettingsUi(extensions, layers);
    expect(all.counts).toEqual({ total: 7, shown: 7, modified: 1 });
    expect(
      buildExtensionSettingsUi(extensions, layers, '@ext:beta.lint').rows.map(
        (r) => r.property.key,
      ),
    ).toEqual(['beta.level']);
    expect(
      buildExtensionSettingsUi(extensions, layers, '@modified').rows.map((r) => r.property.key),
    ).toEqual(['acme.enabled']);
    expect(
      buildExtensionSettingsUi(extensions, layers, 'thorough').rows.map((r) => r.property.key),
    ).toEqual(['acme.mode']);
    expect(all.rows[0]?.sectionTitle).toBe('Acme Tools');
  });

  test('badges sum, cap at 99+, hide at zero, refuse junk counts', () => {
    const badge = planExtensionBadges([
      { extensionId: 'acme.tools', kind: 'updates', count: 2 },
      { extensionId: 'beta.lint', kind: 'updates', count: 1 },
      { extensionId: 'beta.lint', kind: 'recommendations', count: 4 },
      { extensionId: 'bad', kind: 'updates', count: -1 },
    ]);
    expect(badge).toMatchObject({ total: 7, label: '7', visible: true });
    expect(badge.tooltip).toBe('3 updates, 4 recommendations');
    expect(badge.issues.map((i) => i.code)).toEqual(['invalid-badge-count']);
    expect(
      planExtensionBadges([{ extensionId: 'acme.tools', kind: 'updates', count: 150 }]).label,
    ).toBe('99+');
    expect(planExtensionBadges([])).toMatchObject({ total: 0, visible: false, tooltip: '' });
  });

  test('notifications coalesce, order by severity, cap with overflow', () => {
    const plan = planExtensionNotifications(
      [
        { extensionId: 'acme.tools', severity: 'info', message: 'Ready' },
        { extensionId: 'beta.lint', severity: 'error', message: 'Crashed', actions: ['Restart'] },
        { extensionId: 'acme.tools', severity: 'info', message: 'Ready' },
        { extensionId: 'acme.tools', severity: 'warning', message: 'Slow', progress: 40 },
        { extensionId: 'acme.tools', severity: 'info', message: '  ' },
        { extensionId: 'acme.tools', severity: 'info', message: 'Dup', actions: ['Open', 'Open'] },
        { extensionId: 'acme.tools', severity: 'info', message: 'Over', progress: 101 },
      ],
      2,
    );
    expect(plan.visible.map((n) => [n.message, n.occurrences])).toEqual([
      ['Crashed', 1],
      ['Slow', 1],
    ]);
    expect(plan.overflow).toBe(1);
    expect(plan.issues.map((i) => i.code)).toEqual([
      'invalid-notification',
      'invalid-notification',
      'progress-out-of-range',
    ]);
  });

  test('surface plan aggregates rows, badge, notifications, issues', () => {
    const surface = planExtensionSettingsSurface({
      extensions: [{ id: 'acme.tools', configuration }],
      layers: { user: { 'acme.enabled': false } },
      query: '@modified',
      badges: [{ extensionId: 'acme.tools', kind: 'updates', count: 1 }],
      notifications: [{ extensionId: 'acme.tools', severity: 'info', message: 'Hi' }],
    });
    expect(surface.rows.map((r) => r.property.key)).toEqual(['acme.enabled']);
    expect(surface.badge.label).toBe('1');
    expect(surface.notifications.visible[0]?.message).toBe('Hi');
    expect(surface.issues).toEqual([]);
  });
});
