import { describe, expect, test } from 'bun:test';
import { buildProfilePicker } from '../../../packages/client/src/lib/profile-picker/build-profile-picker';

const profile = (id: string, label = id) => ({ id, label, description: `${label} look` });

describe('onboarding profile picker', () => {
  test('built-ins in canonical order regardless of input order', () => {
    const entries = buildProfilePicker({
      profiles: ['windows', 'macos', 'chatgpt', 'claude', 'vscode', 'dockflow'].map((id) =>
        profile(id),
      ),
      activeProfileId: 'vscode',
    });
    expect(entries.map((entry) => entry.id)).toEqual([
      'dockflow',
      'vscode',
      'claude',
      'chatgpt',
      'macos',
      'windows',
    ]);
    expect(entries.filter((entry) => entry.active).map((entry) => entry.id)).toEqual(['vscode']);
  });

  test('user profiles follow built-ins in stored order', () => {
    const entries = buildProfilePicker({
      profiles: [profile('mine-b'), profile('vscode'), profile('mine-a'), profile('dockflow')],
      activeProfileId: null,
    });
    expect(entries.map((entry) => entry.id)).toEqual(['dockflow', 'vscode', 'mine-b', 'mine-a']);
    expect(entries.some((entry) => entry.active)).toBe(false);
  });

  test('duplicates and blank labels drop, text trims', () => {
    const entries = buildProfilePicker({
      profiles: [
        profile('dockflow', ' Dockflow '),
        profile('dockflow', 'Copy'),
        profile('blank', '  '),
        { id: 'nodesc', label: 'No description' },
      ],
      activeProfileId: 'dockflow',
    });
    expect(entries).toEqual([
      { id: 'dockflow', label: 'Dockflow', description: 'Dockflow  look', active: true },
      { id: 'nodesc', label: 'No description', description: '', active: false },
    ]);
  });
});
