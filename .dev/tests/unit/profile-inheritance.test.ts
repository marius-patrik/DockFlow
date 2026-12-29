import { describe, expect, test } from 'bun:test';
import { buildProfileDiff } from '../../../packages/client/src/lib/profile-diff/build-profile-diff';
import {
  EMPTY_PROFILE_STATE,
  expandedProfileStack,
  type ProfileFolder,
  type ProfileState,
  parseKeybindingOverrides,
  parseProfileFolder,
  profileActivationPatch,
  profileChain,
  profileFolderFiles,
  profileFromFiles,
  resolveStack,
  userOverrides,
} from '../../../packages/client/src/lib/theme-stack';

function profile(id: string, settings: Record<string, unknown>, parent?: string): ProfileFolder {
  return {
    manifest: {
      id,
      label: id,
      extends: parent,
      stack: ['layout', 'keybindings'],
    },
    layers: {
      layout: {
        kind: 'layout',
        label: `${id} layout`,
        settings: Object.fromEntries(
          Object.entries(settings).filter(([key]) => key !== 'keybindings.overrides'),
        ),
      },
      keybindings: {
        kind: 'keybindings',
        label: `${id} keybindings`,
        settings: {
          'keybindings.overrides': settings['keybindings.overrides'] ?? {},
        },
      },
    },
  };
}

function stateWith(userProfiles: ProfileFolder[]): ProfileState {
  return { ...EMPTY_PROFILE_STATE, userProfiles };
}

describe('profile inheritance', () => {
  const grandparent = profile('grandparent', {
    'appearance.density': 'compact',
    'appearance.fontSize': 13,
    'keybindings.overrides': { 'app.palette': 'mod+k', 'app.save': 'mod+s' },
  });
  const parent = profile(
    'parent',
    {
      'appearance.density': 'comfortable',
      'keybindings.overrides': { 'app.palette': 'mod+shift+p' },
    },
    'grandparent',
  );
  const child = profile('child', { 'appearance.fontSize': 15 }, 'parent');
  const state = stateWith([grandparent, parent, child]);

  test('chain resolves root-first', () => {
    expect(profileChain(state, 'child').map((entry) => entry.manifest.id)).toEqual([
      'grandparent',
      'parent',
      'child',
    ]);
    expect(profileChain(state, 'missing')).toEqual([]);
  });

  test('cycles and missing parents stop the walk', () => {
    const a = profile('a', {}, 'b');
    const b = profile('b', {}, 'a');
    const orphan = profile('orphan', {}, 'nope');
    const cyclic = stateWith([a, b, orphan]);
    expect(profileChain(cyclic, 'a').map((entry) => entry.manifest.id)).toEqual(['b', 'a']);
    expect(profileChain(cyclic, 'orphan').map((entry) => entry.manifest.id)).toEqual(['orphan']);
  });

  test('expanded stack is parents first; child wins per key and per command', () => {
    const stack = expandedProfileStack(state, 'child');
    expect(stack.map((ref) => `${ref.profileId}:${ref.kind}`)).toEqual([
      'grandparent:layout',
      'grandparent:keybindings',
      'parent:layout',
      'parent:keybindings',
      'child:layout',
      'child:keybindings',
    ]);
    const resolved = resolveStack({ ...state, stack });
    expect(resolved['appearance.density']).toBe('comfortable');
    expect(resolved['appearance.fontSize']).toBe(15);
    expect(resolved['keybindings.overrides']).toEqual({
      'app.palette': 'mod+shift+p',
      'app.save': 'mod+s',
    });
  });

  test('activation patch carries the expanded stack and resolved base', () => {
    const patch = profileActivationPatch({}, state, 'child');
    const next = patch?.['appearance.profileState'] as ProfileState;
    expect(next.activeProfileId).toBe('child');
    expect(next.stack).toEqual(expandedProfileStack(state, 'child'));
    expect(next.base['appearance.density']).toBe('comfortable');
    expect(patch?.['keybindings.overrides']).toEqual({
      'app.palette': 'mod+shift+p',
      'app.save': 'mod+s',
    });
  });
});

describe('keybindings layer', () => {
  test('parse sanitises bindings', () => {
    expect(
      parseKeybindingOverrides({
        'app.palette': 'mod+k',
        'app.bad': 42,
        'app.long': 'x'.repeat(65),
      }),
    ).toEqual({ 'app.palette': 'mod+k' });
    expect(parseKeybindingOverrides('nope')).toEqual({});
  });

  test('layer parse drops smuggled keys and sanitises overrides', () => {
    const parsed = parseProfileFolder({
      manifest: { id: 'keys', label: 'Keys', extends: 'vscode', stack: ['keybindings'] },
      layers: {
        keybindings: {
          kind: 'keybindings',
          label: 'Keys',
          settings: {
            'general.language': 'xx',
            'keybindings.overrides': { 'app.palette': 'mod+k', evil: { nested: true } },
          },
        },
      },
    });
    expect(parsed?.manifest.extends).toBe('vscode');
    expect(parsed?.layers.keybindings?.settings).toEqual({
      'keybindings.overrides': { 'app.palette': 'mod+k' },
    });
  });

  test('user diff is per command; deletion diffs as unbind', () => {
    const base = { 'keybindings.overrides': { 'app.palette': 'mod+k', 'app.save': 'mod+s' } };
    expect(userOverrides({ 'keybindings.overrides': { 'app.palette': 'mod+p' } }, base)).toEqual({
      'keybindings.overrides': { 'app.palette': 'mod+p', 'app.save': '' },
    });
    expect(
      userOverrides({ 'keybindings.overrides': { ...base['keybindings.overrides'] } }, base),
    ).toEqual({});
  });

  test('folder export/import round-trips extends and keybindings.yaml', () => {
    const child = profile(
      'child',
      { 'keybindings.overrides': { 'app.palette': 'mod+k' } },
      'vscode',
    );
    const files = profileFolderFiles(child);
    expect(files['keybindings.yaml']).toContain('mod+k');
    const back = profileFromFiles(files);
    expect(back?.manifest.extends).toBe('vscode');
    expect(back?.layers.keybindings?.settings['keybindings.overrides']).toEqual({
      'app.palette': 'mod+k',
    });
  });

  test('layer diff flattens overrides per command', () => {
    const diff = buildProfileDiff(
      [
        {
          profileId: 'parent',
          kind: 'keybindings',
          label: 'Parent keybindings',
          settings: { 'keybindings.overrides': { 'app.palette': 'mod+k' } },
        },
        {
          profileId: 'child',
          kind: 'keybindings',
          label: 'Child keybindings',
          settings: { 'keybindings.overrides': { 'app.palette': 'mod+p' } },
        },
      ],
      {},
    );
    expect(diff).toHaveLength(1);
    expect(diff[0]!.key).toBe('keybindings.overrides.app.palette');
    expect(diff[0]!.value).toBe('mod+p');
    expect(diff[0]!.contributions.map((entry) => entry.profileId)).toEqual(['parent', 'child']);
  });
});
