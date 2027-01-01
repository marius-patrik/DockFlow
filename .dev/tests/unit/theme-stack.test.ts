import { beforeAll, describe, expect, test } from 'bun:test';
import {
  allProfiles,
  BUILTIN_PROFILES,
  EMPTY_PROFILE_STATE,
  ensureBuiltinProfile,
  expandedProfileStack,
  findProfile,
  migrateLegacyProfileSettings,
  NO_PROFILE_BUCKET,
  parseProfileFolder,
  parseProfileState,
  profileActivationPatch,
  profileFolderFiles,
  profileFromFiles,
  profileStackApplied,
  resolveStack,
  resolveThemedValues,
  SCHEMA_DEFAULTS,
  snapshotProfileSettings,
  stackPatch,
  THEME_LAYER_KINDS,
  THEME_MANAGED_KEYS,
  userOverrides,
  vscodeThemeProfile,
} from '../../../packages/lib/src/theme-stack';

beforeAll(async () => {
  await Promise.all(BUILTIN_PROFILES.map((p) => ensureBuiltinProfile(p.manifest.id)));
});

describe('builtin profiles', () => {
  test('eight profiles, each a folder with every layer kind', () => {
    expect(BUILTIN_PROFILES.map((p) => p.manifest.id).sort()).toEqual([
      'chatgpt',
      'claude',
      'dockflow',
      'macos',
      'vscode',
      'windows',
      'windows-xp',
      'zed',
    ]);
    for (const profile of BUILTIN_PROFILES) {
      for (const kind of THEME_LAYER_KINDS) {
        expect(profile.layers[kind]).toBeDefined();
      }
      expect(profile.manifest.stack.length).toBeGreaterThan(0);
    }
  });

  test('dockflow/macos/windows share the floating-window setup resolved', () => {
    for (const id of ['dockflow', 'macos', 'windows']) {
      // Resolved over the schema defaults: the Dockflow profile is
      // the defaults, so its layers do not restate these values.
      const resolved = {
        ...SCHEMA_DEFAULTS,
        ...resolveStack({
          ...EMPTY_PROFILE_STATE,
          stack: expandedProfileStack(EMPTY_PROFILE_STATE, id),
        }),
      };
      expect(resolved['appearance.floatingCorners']).toBe('rounded');
      expect(resolved['appearance.windowMinimizeEffect']).not.toBeUndefined();
      expect(resolved['appearance.windowMinimizeEffect']).not.toBe('none');
      expect(resolved['general.pinnedDockMinimizeIntoIcon']).toBe(true);
      expect(resolved['appearance.material']).not.toBeUndefined();
      expect(resolved['appearance.material']).not.toBe('flat');
    }
  });

  test('windows/macos have no sidebar; macos has titlebar, no status bar', () => {
    for (const id of ['windows', 'macos']) {
      const layout = BUILTIN_PROFILES.find((p) => p.manifest.id === id)?.layers.layout?.settings;
      const shell = layout?.['general.shellLayout'] as
        | { hiddenRegions?: string[]; regions?: Record<string, { elementId: string }[]> }
        | undefined;
      expect(shell?.hiddenRegions).toContain('sidebar');
      expect(shell?.hiddenRegions).toContain('statusbar');
      expect(layout?.['appearance.sidebarCollapsed']).toBe(true);
      expect(layout?.['general.secondarySidebarEnabled']).toBe(false);
      expect(layout?.['general.secondarySidebarToggleLocation']).toBe('hidden');
      const elements = Object.values(shell?.regions ?? {}).flat();
      expect(elements.some((e) => e.elementId === 'sidebar-toggle')).toBe(false);
    }
    const macos = BUILTIN_PROFILES.find((p) => p.manifest.id === 'macos')?.layers.layout?.settings;
    const macShell = macos?.['general.shellLayout'] as
      | { hiddenRegions?: string[]; regions?: Record<string, { elementId: string }[]> }
      | undefined;
    expect(macShell?.hiddenRegions).toContain('statusbar');
    expect(macShell?.hiddenRegions?.filter((r) => r === 'titlebar' || r === 'statusbar')).toEqual([
      'statusbar',
    ]);
    expect(macShell?.regions?.titlebar?.length).toBeGreaterThan(0);
    // Account control survives the sidebar removal (titlebar on macOS).
    expect(macShell?.regions?.titlebar?.some((e) => e.elementId === 'account-menu')).toBe(true);
  });

  test('layers only set theme-managed keys', () => {
    const managed = new Set<string>(THEME_MANAGED_KEYS);
    for (const profile of BUILTIN_PROFILES) {
      for (const doc of Object.values(profile.layers)) {
        for (const key of Object.keys(doc?.settings ?? {})) {
          expect(managed.has(key)).toBe(true);
        }
      }
    }
  });
});

describe('parseProfileFolder / parseProfileState', () => {
  test('rejects garbage and bad ids', () => {
    expect(parseProfileFolder(null)).toBeNull();
    expect(parseProfileFolder({ manifest: { id: '../evil' }, layers: {} })).toBeNull();
    expect(parseProfileState('nope')).toEqual(EMPTY_PROFILE_STATE);
  });

  test('smuggled non-managed keys are dropped on parse', () => {
    const profile = parseProfileFolder({
      manifest: { id: 'evil', label: 'Evil', stack: ['layout'] },
      layers: {
        layout: {
          kind: 'layout',
          label: 'x',
          settings: { 'general.language': 'xx', 'appearance.density': 'compact' },
        },
      },
    });
    expect(profile?.layers.layout?.settings).toEqual({ 'appearance.density': 'compact' });
  });

  test('state parse filters invalid stack refs, defaults enabled true', () => {
    const state = parseProfileState({
      activeProfileId: 'vscode',
      stack: [
        { profileId: 'vscode', kind: 'layout' },
        { profileId: 'vscode', kind: 'nope' },
        { kind: 'color' },
        'junk',
      ],
      userProfiles: [],
      base: {},
    });
    expect(state.stack).toEqual([{ profileId: 'vscode', kind: 'layout', enabled: true }]);
  });

  test('user profile shadows builtin with same id', () => {
    const state = parseProfileState({
      userProfiles: [
        {
          manifest: { id: 'vscode', label: 'Mine', stack: ['layout'] },
          layers: { layout: { kind: 'layout', label: 'x', settings: {} } },
        },
      ],
    });
    expect(findProfile(state, 'vscode')?.manifest.label).toBe('Mine');
    expect(allProfiles(state).filter((p) => p.manifest.id === 'vscode')).toHaveLength(1);
    expect(findProfile(state, 'missing')).toBeNull();
  });
});

describe('stack resolution', () => {
  test('later layers override earlier per key; disabled layers skipped', () => {
    const state = {
      ...EMPTY_PROFILE_STATE,
      stack: [
        { profileId: 'vscode', kind: 'layout' as const, enabled: true },
        { profileId: 'claude', kind: 'layout' as const, enabled: true },
        { profileId: 'windows', kind: 'layout' as const, enabled: false },
      ],
    };
    const resolved = resolveStack(state);
    // Claude layout is spacious; it wins over VS Code compact.
    expect(resolved['appearance.density']).toBe('spacious');
  });

  test('activation applies profile; unknown profile is null', () => {
    const values: Record<string, unknown> = { 'appearance.density': 'comfortable' };
    expect(profileActivationPatch(values, EMPTY_PROFILE_STATE, 'nope')).toBeNull();
    const patch = profileActivationPatch(values, EMPTY_PROFILE_STATE, 'vscode');
    expect(patch?.['appearance.density']).toBe('compact');
    expect(patch?.['appearance.sidebarPosition']).toBe('left');
  });

  test('every built-in activation patch carries its resolved look (welcome picker)', () => {
    // Regression: the welcome "Pick a look" cards activated without
    // preloading lazy layers, so the patch resolved an empty stack
    // and only flipped the active id; macOS additionally shipped a
    // malformed color.json that made its layer load reject. With
    // layers loaded (beforeAll), every card's patch must carry a
    // non-empty resolved base plus theme vars.
    for (const profile of BUILTIN_PROFILES) {
      const patch = profileActivationPatch({}, EMPTY_PROFILE_STATE, profile.manifest.id);
      expect(patch).not.toBeNull();
      const state = parseProfileState(patch?.['appearance.profileState']);
      expect(state.activeProfileId).toBe(profile.manifest.id);
      expect(Object.keys(state.base).length).toBeGreaterThan(0);
      expect(patch?.['appearance.themeVars']).toBeDefined();
    }
  });

  test('settings are per profile: tweak stays with its profile, restored on return', () => {
    const values: Record<string, unknown> = {};
    const vscodePatch = profileActivationPatch(values, EMPTY_PROFILE_STATE, 'vscode') ?? {};
    const afterVscode = { ...values, ...vscodePatch };
    const tweaked: Record<string, unknown> = {
      ...afterVscode,
      'appearance.density': 'comfortable',
    };
    const state = parseProfileState(afterVscode['appearance.profileState']);
    const claudePatch = profileActivationPatch(tweaked, state, 'claude') ?? {};
    const afterClaude = { ...tweaked, ...claudePatch };
    // Claude shows its own density, not the VS Code tweak.
    expect(afterClaude['appearance.density']).toBe('spacious');
    expect(afterClaude['appearance.theme']).toBe('light');
    const backPatch =
      profileActivationPatch(
        afterClaude,
        parseProfileState(afterClaude['appearance.profileState']),
        'vscode',
      ) ?? {};
    const backInVscode = { ...afterClaude, ...backPatch };
    expect(backInVscode['appearance.density']).toBe('comfortable');
  });

  test('resolveThemedValues with empty stack returns values untouched', () => {
    const values = { 'appearance.density': 'compact' };
    expect(resolveThemedValues(values, EMPTY_PROFILE_STATE)).toBe(values);
  });

  test('stackPatch with a disabled-only stack sets no managed keys', () => {
    const patch = stackPatch({}, EMPTY_PROFILE_STATE, [
      { profileId: 'vscode', kind: 'layout', enabled: false },
    ]);
    expect(patch['appearance.density']).toBeUndefined();
    expect(patch['appearance.profileState']).toBeDefined();
  });

  test('userOverrides diffs against base, themeVars per variable', () => {
    const overrides = userOverrides(
      {
        'appearance.density': 'spacious',
        'appearance.themeVars': { dark: { '--background': '#000', '--foreground': '#fff' } },
      },
      {
        'appearance.density': 'compact',
        'appearance.themeVars': { dark: { '--background': '#111', '--foreground': '#fff' } },
      },
    );
    expect(overrides['appearance.density']).toBe('spacious');
    expect(overrides['appearance.themeVars']).toEqual({ dark: { '--background': '#000' } });
  });
});

describe('settings per profile', () => {
  const activate = (values: Record<string, unknown>, profileId: string) => ({
    ...values,
    ...(profileActivationPatch(
      values,
      parseProfileState(values['appearance.profileState']),
      profileId,
    ) ?? {}),
  });

  test('incomplete base renders the active profile, not the previous one', () => {
    // Legacy record: Dockflow stack active, base never written, live
    // values still carrying the macOS look. The stack wins for every
    // managed key the base cannot prove is a user tweak.
    const macos = activate({}, 'macos');
    const dockflowStack = parseProfileState(
      activate({}, 'dockflow')['appearance.profileState'],
    ).stack;
    const legacy: Record<string, unknown> = {
      ...macos,
      'appearance.profileState': {
        activeProfileId: 'dockflow',
        stack: dockflowStack,
        userProfiles: [],
        base: {},
        settingsByProfile: {},
      },
    };
    const effective = resolveThemedValues(
      legacy,
      parseProfileState(legacy['appearance.profileState']),
    );
    expect(effective['general.pinnedPlacement']).toBe('sidebar');
    expect(effective['appearance.sidebarPosition']).toBe('right');
    expect(effective['appearance.sidebarVisible']).toBe(true);
    expect(effective['appearance.statusbarVisible']).toBe(true);
    // Leaving the legacy state stores no macOS look in the Dockflow bucket.
    const switched = activate(legacy, 'windows');
    const buckets = parseProfileState(switched['appearance.profileState']).settingsByProfile;
    expect(buckets.dockflow?.['general.pinnedPlacement']).toBeUndefined();
    expect(buckets.dockflow?.['appearance.sidebarPosition']).toBeUndefined();
  });

  test('poisoned bucket renders its own profile and is repaired in place', () => {
    // Bucket captured from the macOS live look before the
    // incomplete-base guard: most managed keys are macOS resolved
    // values verbatim. Switching to Dockflow must render Dockflow,
    // keep the non-managed preference, and persist a clean bucket.
    const macos = activate({}, 'macos');
    const macosState = parseProfileState(macos['appearance.profileState']);
    const poisonedBucket = {
      ...macosState.base,
      'explorer.favourites': ['notes'],
    };
    const stored: Record<string, unknown> = {
      ...macos,
      'appearance.profileState': {
        ...macosState,
        settingsByProfile: { dockflow: poisonedBucket },
      },
    };
    // Already sitting in the poisoned profile: load-time resolution
    // renders Dockflow without needing a switch first.
    const sittingState = parseProfileState(activate(stored, 'dockflow')['appearance.profileState']);
    const sitting = { ...macos, 'appearance.profileState': sittingState };
    expect(resolveThemedValues(sitting, sittingState)['general.pinnedPlacement']).toBe('sidebar');
    const dockflow = activate(stored, 'dockflow');
    const dockflowState = parseProfileState(dockflow['appearance.profileState']);
    const effective = resolveThemedValues(dockflow, dockflowState);
    expect(effective['appearance.material']).not.toBe(macos['appearance.material']);
    expect(effective['general.pinnedPlacement']).toBe('sidebar');
    expect(effective['appearance.sidebarPosition']).toBe('right');
    expect(effective['explorer.favourites']).toEqual(['notes']);
    expect(dockflowState.settingsByProfile.dockflow).toEqual({
      'explorer.favourites': ['notes'],
    });
    // Leaving and returning keeps rendering Dockflow: the capture on
    // the way out stores no macOS look either.
    const back = activate(activate(dockflow, 'windows'), 'dockflow');
    const backState = parseProfileState(back['appearance.profileState']);
    expect(resolveThemedValues(back, backState)['general.pinnedPlacement']).toBe('sidebar');
    expect(backState.settingsByProfile.dockflow?.['appearance.material']).toBeUndefined();
  });

  test('non-managed settings and extras are scoped per profile', () => {
    let values = activate({ 'general.language': 'en' }, 'vscode');
    values = {
      ...values,
      'general.language': 'cs',
      'general.pinnedPanels': ['files', 'agent'],
      'keybindings.overrides': { 'palette.open': 'mod+p' },
      'editor.fontSize': 18,
    };
    values = activate(values, 'macos');
    // First visit inherits non-managed account preferences…
    expect(values['general.language']).toBe('cs');
    // …but keybindings are theme-managed (keybindings layer): the new
    // profile's own layer governs, outgoing bindings stay in their bucket.
    expect(values['keybindings.overrides']).toEqual({});
    // …but theme-managed keys come from the profile, not the VS Code tweaks.
    expect(values['general.pinnedPanels']).not.toEqual(['files', 'agent']);
    values = { ...values, 'general.language': 'sk', 'editor.fontSize': 12 };
    values = activate(values, 'vscode');
    expect(values['general.language']).toBe('cs');
    expect(values['general.pinnedPanels']).toEqual(['files', 'agent']);
    expect(values['keybindings.overrides']).toEqual({ 'palette.open': 'mod+p' });
    expect(values['editor.fontSize']).toBe(18);
    values = activate(values, 'macos');
    expect(values['general.language']).toBe('sk');
    expect(values['editor.fontSize']).toBe(12);
  });

  test('snapshot is diff form and excludes profile meta', () => {
    const snapshot = snapshotProfileSettings({
      'appearance.density': 'comfortable',
      'general.language': 'cs',
      'appearance.profileState': { activeProfileId: 'vscode' },
      'general.pinnedPanelsDocumentMigrated': true,
      'general.shellLayout': null,
    });
    expect(snapshot).toEqual({ 'general.language': 'cs', 'general.shellLayout': null });
    // A managed tweak equal to the schema default is stored when it
    // differs from the stack base.
    expect(
      snapshotProfileSettings(
        { 'appearance.density': 'comfortable' },
        { 'appearance.density': 'compact' },
      ),
    ).toEqual({ 'appearance.density': 'comfortable' });
  });

  test('legacy global record migrates into the active bucket', () => {
    const legacy: Record<string, unknown> = {
      'general.language': 'cs',
      'appearance.density': 'spacious',
      'appearance.profileState': {
        activeProfileId: 'vscode',
        stack: [{ profileId: 'vscode', kind: 'layout', enabled: true }],
        userProfiles: [],
        base: {},
      },
    };
    const migrated = migrateLegacyProfileSettings(legacy);
    const state = parseProfileState(migrated['appearance.profileState']);
    expect(state.settingsByProfile.vscode).toEqual({
      'general.language': 'cs',
      'appearance.density': 'spacious',
    });
    // Idempotent, and a record with no profile state is untouched.
    expect(migrateLegacyProfileSettings(migrated)).toBe(migrated);
    const bare = { 'general.language': 'cs' };
    expect(migrateLegacyProfileSettings(bare)).toBe(bare);
  });

  test('clear stack round-trips through the no-profile bucket', () => {
    let values = activate({ 'general.language': 'en' }, 'vscode');
    values = { ...values, 'general.language': 'cs' };
    const cleared = {
      ...values,
      ...stackPatch(values, parseProfileState(values['appearance.profileState']), [], null),
    };
    expect(parseProfileState(cleared['appearance.profileState']).activeProfileId).toBeNull();
    // First clear inherits non-managed; tweak it, leave, and return.
    const tweaked = { ...cleared, 'general.language': 'sk' };
    const inVscode = activate(tweaked, 'vscode');
    expect(inVscode['general.language']).toBe('cs');
    const back = {
      ...inVscode,
      ...stackPatch(inVscode, parseProfileState(inVscode['appearance.profileState']), [], null),
    };
    expect(back['general.language']).toBe('sk');
    const state = parseProfileState(back['appearance.profileState']);
    expect(state.settingsByProfile[NO_PROFILE_BUCKET]?.['general.language']).toBe('sk');
  });

  test('parse drops malformed buckets and meta keys inside snapshots', () => {
    const state = parseProfileState({
      settingsByProfile: {
        vscode: { 'general.language': 'cs', 'appearance.profileState': { evil: true } },
        '../evil': { 'general.language': 'xx' },
        macos: 'junk',
        [NO_PROFILE_BUCKET]: {},
      },
    });
    expect(state.settingsByProfile).toEqual({
      vscode: { 'general.language': 'cs' },
      [NO_PROFILE_BUCKET]: {},
    });
  });

  test('reapplying the active profile preserves live tweaks', () => {
    let values = activate({}, 'vscode');
    values = { ...values, 'appearance.density': 'spacious' };
    values = activate(values, 'vscode');
    expect(values['appearance.density']).toBe('spacious');
  });

  test('switch tour: every built-in restores its own tweaks on return', () => {
    // UX §20 Settings/profiles/themes (TODO row 67): profile switch
    // is instant (one atomic patch carries the new active id and its
    // resolved look), reversible, and never loses user tweaks.
    const densities = ['compact', 'comfortable', 'spacious'];
    const tweaks = new Map<string, { fontSize: number; density: string; background: string }>();
    let values: Record<string, unknown> = {};
    for (const [index, profile] of BUILTIN_PROFILES.entries()) {
      const id = profile.manifest.id;
      const patch =
        profileActivationPatch(values, parseProfileState(values['appearance.profileState']), id) ??
        {};
      // Instant: the single patch already names the target profile
      // and carries its resolved base, so applying it is the switch.
      const patchState = parseProfileState(patch['appearance.profileState']);
      expect(patchState.activeProfileId).toBe(id);
      expect(Object.keys(patchState.base).length).toBeGreaterThan(0);
      values = { ...values, ...patch };
      const tweak = {
        fontSize: 13 + index,
        density: densities[index % densities.length] ?? 'comfortable',
        background: `#10000${index}`,
      };
      tweaks.set(id, tweak);
      const themeVars = values['appearance.themeVars'] as
        | { dark?: Record<string, string>; light?: Record<string, string> }
        | undefined;
      values = {
        ...values,
        'editor.fontSize': tweak.fontSize,
        'appearance.density': tweak.density,
        'appearance.themeVars': {
          dark: { ...themeVars?.dark, '--background': tweak.background },
          light: { ...themeVars?.light },
        },
      };
    }
    // Second lap in reverse: each profile gives back exactly the
    // tweaks made while it was active, none of its neighbours'.
    for (const profile of [...BUILTIN_PROFILES].reverse()) {
      const id = profile.manifest.id;
      values = activate(values, id);
      const tweak = tweaks.get(id);
      expect(values['editor.fontSize']).toBe(tweak?.fontSize);
      expect(values['appearance.density']).toBe(tweak?.density);
      const themeVars = values['appearance.themeVars'] as
        | { dark?: Record<string, string> }
        | undefined;
      expect(themeVars?.dark?.['--background']).toBe(tweak?.background);
    }
  });
});

describe('folder import/export + VS Code themes', () => {
  test('folder files round-trip through profileFromFiles', () => {
    const macos = BUILTIN_PROFILES.find((p) => p.manifest.id === 'macos');
    if (!macos) throw new Error('macos profile missing');
    const imported = profileFromFiles(profileFolderFiles(macos));
    expect(imported?.manifest.id).toBe('macos');
    expect(imported?.layers.layout?.settings).toEqual(macos.layers.layout?.settings);
  });

  test('VS Code colour theme converts to colour-only profile', () => {
    const profile = vscodeThemeProfile({
      name: 'My Theme!',
      type: 'dark',
      colors: { 'editor.background': '#101010', 'unknown.key': '#fff' },
    });
    expect(profile?.manifest.id).toBe('my-theme');
    expect(profile?.manifest.stack).toEqual(['color']);
    const vars = (
      (profile?.layers.color?.settings['appearance.themeVars'] ?? {}) as {
        dark: Record<string, string>;
      }
    ).dark;
    expect(vars['--editor-background']).toBe('#101010');
    expect(vars['--background']).toBe('#101010');
    expect(vscodeThemeProfile({ colors: {} })).toBeNull();
    expect(vscodeThemeProfile({})).toBeNull();
  });
});

describe('stack edits do not leak removed layers', () => {
  const profile = parseProfileFolder({
    manifest: { id: 'leaky', label: 'Leaky', stack: ['layout', 'color'] },
    layers: {
      layout: {
        kind: 'layout',
        label: 'layout',
        settings: { 'appearance.density': 'compact' },
      },
      color: {
        kind: 'color',
        label: 'color',
        settings: { 'appearance.themeVars': { dark: { '--background': '#111111' } } },
      },
    },
  });
  if (!profile) throw new Error('profile did not parse');
  const base = {
    'appearance.density': 'compact',
    'appearance.themeVars': { dark: { '--background': '#111111' } },
  };
  const state = {
    ...EMPTY_PROFILE_STATE,
    activeProfileId: 'leaky',
    userProfiles: [profile],
    base,
  };

  test('same-profile stackPatch resets keys the new stack dropped', () => {
    const patch = stackPatch({ ...base }, { ...state, stack: [] }, []);
    expect(patch['appearance.density']).toBe('comfortable');
    expect(patch['appearance.themeVars']).toEqual({});
  });

  test('resolveThemedValues prunes removed-layer vars, keeps user vars', () => {
    const values = {
      'appearance.density': 'compact',
      'appearance.themeVars': { dark: { '--background': '#111111', '--foreground': '#eeeeee' } },
    };
    const effective = resolveThemedValues(values, {
      ...state,
      stack: [{ profileId: 'leaky', kind: 'layout' as const, enabled: true }],
    });
    expect(effective['appearance.density']).toBe('compact');
    expect(effective['appearance.themeVars']).toEqual({ dark: { '--foreground': '#eeeeee' } });
  });

  test('preset-only tweak is a user override', () => {
    expect(
      userOverrides(
        { 'appearance.themeVars': { preset: 'oled', dark: {} } },
        { 'appearance.themeVars': { preset: 'custom', dark: {} } },
      ),
    ).toEqual({ 'appearance.themeVars': { preset: 'oled' } });
  });

  test('parse dedupes stack kinds, stack refs and user profile ids', () => {
    const dup = parseProfileFolder({
      manifest: { id: 'dup', label: 'Dup', stack: ['layout', 'layout', 'color'] },
      layers: {},
    });
    expect(dup?.manifest.stack).toEqual(['layout', 'color']);
    const parsed = parseProfileState({
      stack: [
        { profileId: 'dup', kind: 'layout' },
        { profileId: 'dup', kind: 'layout', enabled: false },
      ],
      userProfiles: [
        { manifest: { id: 'dup', label: 'First', stack: [] }, layers: {} },
        { manifest: { id: 'dup', label: 'Second', stack: [] }, layers: {} },
      ],
    });
    expect(parsed.stack).toEqual([{ profileId: 'dup', kind: 'layout', enabled: true }]);
    expect(parsed.userProfiles.map((entry) => entry.manifest.label)).toEqual(['First']);
  });

  test('VS Code import drops non-hex colours and classifies by surface', () => {
    const imported = vscodeThemeProfile({
      name: 'Pale',
      colors: {
        'editor.background': '#FFFFFF',
        'editor.foreground': 'url(evil)',
        'sideBar.background': '#eeeeee',
      },
    });
    expect(imported?.layers.color?.settings['appearance.theme']).toBe('light');
    const themeVars = imported?.layers.color?.settings['appearance.themeVars'] as
      | { light: Record<string, string> }
      | undefined;
    const vars = themeVars?.light ?? {};
    expect(vars['--background']).toBe('#ffffff');
    expect(vars['--editor-foreground']).toBeUndefined();
  });

  test('an unmapped colours file does not block a later theme file', () => {
    const imported = profileFromFiles({
      'a.json': JSON.stringify({ colors: { 'unknown.key': '#ffffff' } }),
      'b.theme': '[Control Panel\\Colors]\nWindow=0 0 0\nWindowText=255 255 255\n',
    });
    expect(imported?.layers.color?.settings['appearance.theme']).toBe('dark');
  });

  test('scheduled theme times are per-profile colour-layer settings (UX §7)', () => {
    expect(THEME_MANAGED_KEYS).toContain('appearance.themeScheduleLightAt');
    expect(THEME_MANAGED_KEYS).toContain('appearance.themeScheduleDarkAt');
    const state = {
      ...EMPTY_PROFILE_STATE,
      activeProfileId: 'night-owl',
      stack: [{ profileId: 'night-owl', kind: 'color' as const, enabled: true }],
      userProfiles: [
        {
          manifest: { id: 'night-owl', label: 'Night owl', stack: ['color' as const] },
          layers: {
            color: {
              kind: 'color' as const,
              label: 'Night owl colour',
              settings: {
                'appearance.theme': 'scheduled',
                'appearance.themeScheduleLightAt': '10:00',
                'appearance.themeScheduleDarkAt': '22:30',
              },
            },
          },
        },
      ],
    };
    const resolved = resolveStack(state);
    expect(resolved['appearance.theme']).toBe('scheduled');
    expect(resolved['appearance.themeScheduleLightAt']).toBe('10:00');
    expect(resolved['appearance.themeScheduleDarkAt']).toBe('22:30');
  });
});

describe('profileStackApplied', () => {
  const seededState = (profileId: string) => ({
    ...EMPTY_PROFILE_STATE,
    activeProfileId: profileId,
    stack: THEME_LAYER_KINDS.map((kind) => ({ profileId, kind, enabled: true })),
  });

  test('empty stack is applied; a loaded seeded built-in stack is applied', () => {
    expect(profileStackApplied(EMPTY_PROFILE_STATE)).toBe(true);
    // beforeAll loaded every built-in, so the seeded claude stack
    // resolves its real (light) documents.
    const state = seededState('claude');
    expect(profileStackApplied(state)).toBe(true);
    expect(resolveStack(state)['appearance.theme']).toBe('light');
  });

  test('a lazy built-in whose documents have not loaded is not applied', () => {
    const claude = BUILTIN_PROFILES.find((profile) => profile.manifest.id === 'claude');
    if (!claude) throw new Error('claude builtin missing');
    const loadedLayers = claude.layers;
    claude.layers = {};
    try {
      expect(profileStackApplied(seededState('claude'))).toBe(false);
    } finally {
      claude.layers = loadedLayers;
    }
    expect(profileStackApplied(seededState('claude'))).toBe(true);
  });

  test('disabled refs never block; enabled refs need their document', () => {
    const userProfile = {
      manifest: { id: 'mine', label: 'Mine', stack: ['color' as const] },
      layers: {
        color: {
          kind: 'color' as const,
          label: 'Mine colour',
          settings: { 'appearance.theme': 'light' },
        },
      },
    };
    const base = { ...EMPTY_PROFILE_STATE, activeProfileId: 'mine', userProfiles: [userProfile] };
    expect(
      profileStackApplied({
        ...base,
        stack: [
          { profileId: 'mine', kind: 'color' as const, enabled: true },
          { profileId: 'mine', kind: 'layout' as const, enabled: false },
        ],
      }),
    ).toBe(true);
    expect(
      profileStackApplied({
        ...base,
        stack: [{ profileId: 'mine', kind: 'layout' as const, enabled: true }],
      }),
    ).toBe(false);
    expect(
      profileStackApplied({
        ...base,
        stack: [{ profileId: 'gone', kind: 'color' as const, enabled: true }],
      }),
    ).toBe(false);
  });
});
