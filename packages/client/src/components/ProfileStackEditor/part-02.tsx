/** Part 2 of 3 — split from ../ProfileStackEditor.tsx; entry re-exports all parts. */

import { parseVsCodeIconThemeDocuments } from '@dockflow/lib/vscode-format/icon-theme-document';
import { codeProfileFromProfile } from '@dockflow/plugin-code/functions/code-profile/code-profile-from-profile';
import { parseCodeProfile } from '@dockflow/plugin-code/functions/code-profile/parse-code-profile';
import { profileFromCodeProfile } from '@dockflow/plugin-code/functions/code-profile/profile-from-code-profile';
import { serializeCodeProfile } from '@dockflow/plugin-code/functions/code-profile/serialize-code-profile';
import { serializeVsCodeFileIconTheme } from '@dockflow/plugin-code/functions/vscode-format/serialize-vscode-file-icon-theme';
import { serializeVsCodeProductIconTheme } from '@dockflow/plugin-code/functions/vscode-format/serialize-vscode-product-icon-theme';
import { BRAND_ICONS, BrandIcon } from '@dockflow/plugin-explorer/components/file-icons';
import { useMutation } from '@tanstack/react-query';
import { cn } from 'cn';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  ArrowDown,
  ArrowUp,
  Download,
  Plus,
  RotateCcw,
  Search,
  Upload,
  X,
} from '@/components/AnimatedIcon';
import { CustomSvgIcon } from '@/components/CustomSvgIcon';
import { ProfileDiffView } from '@/components/ProfileDiffView';
import { PANEL_ICON_NAMES, PANEL_ICONS } from '@/components/panel-icons';
import { applyProfilePatchWithUndo } from '@/components/profile-patch-undo';
import { SurfaceIntro } from '@/components/SurfaceIntro';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Switch } from '@/components/ui/switch';
import { toast } from '@/components/ui/toast';
import { VersionHistoryDialog } from '@/components/version-history-dialog';
import { useSession } from '@/lib/auth-client';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { buildIconPack } from '@/lib/icon-pack/build-icon-pack';
import { mergeIconPack } from '@/lib/icon-pack/merge-icon-pack';
import { parseIconPack } from '@/lib/icon-pack/parse-icon-pack';
import { parseCustomIcons, sanitizeSvg } from '@/lib/icon-theme';
import { PANEL_IDS, panelTitle } from '@/lib/layout';
import { buildSuccessToast } from '@/lib/panel-states/build-success-toast';
import { celebrateMilestone } from '@/lib/panel-states/celebrate-milestone';
import { buildProfileImportReport } from '@/lib/profile-import/build-profile-import-report';
import { profilePreviewSwatches } from '@/lib/profile-preview/profile-preview-swatches';
import {
  allProfiles,
  BUILTIN_PROFILES,
  ensureAllBuiltinProfiles,
  ensureBuiltinProfile,
  expandedProfileStack,
  findProfile,
  type ProfileFolder,
  type ProfileState,
  parseProfileFolder,
  parseProfileState,
  profileActivationPatch,
  profileChain,
  profileFolderFiles,
  profileFromFiles,
  resolveStack,
  snapshotProfileSettings,
  stackPatch,
  THEME_LAYER_KINDS,
} from '@/lib/theme-stack';
import { useTRPC } from '@/lib/trpc';
import { getSettingsValues } from '../../lib/get-settings-values';
import { unzipFiles } from '../../lib/unzip-files';
import { updateSettingsValues } from '../../lib/update-settings-values';
import { useSetting } from '../../lib/use-setting';
import { zipFiles } from '../../lib/zip-files';
import { profileSyncInput } from './part-01';
import { AddLayerRow } from './part-03';
import { snapshotProfileLayers } from './snapshot-profile-layers';

export function ProfileStackEditor() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const rawState = useSetting<unknown>('appearance.profileState');
  const state = useMemo(() => parseProfileState(rawState), [rawState]);
  const profiles = allProfiles(state);
  const [newName, setNewName] = useState('');
  const [versionHistoryOpen, setVersionHistoryOpen] = useState(false);
  const [iconQuery, setIconQuery] = useState('');
  const [mapTarget, setMapTarget] = useState('');
  const [mapIcon, setMapIcon] = useState('');
  const [mapColor, setMapColor] = useState('');
  const [mapScope, setMapScope] = useState<'panel' | 'file'>('panel');
  const zipInput = useRef<HTMLInputElement>(null);
  const folderInput = useRef<HTMLInputElement>(null);
  const svgInput = useRef<HTMLInputElement>(null);
  const packInput = useRef<HTMLInputElement>(null);
  const syncMutation = useMutation(trpc.profiles.sync.mutationOptions());

  // Built-in layer documents lazy-load; the editor needs every folder
  // complete (stack edits, export), so load them all on mount.
  const [, setBuiltinsLoaded] = useState(0);
  useEffect(() => {
    fireAndForget(
      'load built-in profile layers',
      Promise.all(BUILTIN_PROFILES.map((p) => ensureBuiltinProfile(p.manifest.id))).then(() =>
        setBuiltinsLoaded((n) => n + 1),
      ),
    );
  }, []);

  const values = () => getSettingsValues();

  const persistState = (next: ProfileState, patch: Record<string, unknown> = {}) => {
    updateSettingsValues({ ...patch, 'appearance.profileState': next });
    if (session) {
      syncMutation.mutate(
        { profiles: next.userProfiles.map(profileSyncInput) },
        {
          onError: (error) =>
            toast.add({ title: 'Profile folder sync failed', description: error.message }),
        },
      );
    }
  };

  const activate = async (profileId: string) => {
    // Inheritance: every chain profile's layers must be loaded so the
    // resolved base is complete.
    await ensureAllBuiltinProfiles();
    const previous = values();
    const patch = profileActivationPatch(previous, state, profileId);
    if (!patch) return;
    const nextState = patch['appearance.profileState'] as ProfileState;
    // persistState also syncs profile folders; the undo toast then
    // restores the exact previous settings values.
    persistState(nextState, patch);
    applyProfilePatchWithUndo(
      previous,
      patch,
      findProfile(state, profileId)?.manifest.label ?? profileId,
      true,
    );
  };

  // Stack edits are edits within the active profile (its settings bucket
  // stays); clearing the stack switches to the no-profile bucket and
  // restores its settings.
  const applyStack = async (stack: ProfileState['stack']) => {
    await Promise.all(
      [...new Set(stack.map((ref) => ref.profileId))].map((id) => ensureBuiltinProfile(id)),
    );
    const patch = stackPatch(values(), state, stack);
    persistState(patch['appearance.profileState'] as ProfileState, patch);
  };

  const clearStack = () => {
    const patch = stackPatch(values(), state, [], null);
    persistState(patch['appearance.profileState'] as ProfileState, patch);
  };

  const moveLayer = (index: number, delta: number) => {
    const target = index + delta;
    if (target < 0 || target >= state.stack.length) return;
    const stack = [...state.stack];
    const currentItem = stack[index];
    const nextItem = stack[target];
    if (currentItem === undefined || nextItem === undefined) return;
    stack[index] = nextItem;
    stack[target] = currentItem;
    fireAndForget('apply reordered profile stack', applyStack(stack));
  };

  const saveCurrentAsProfile = () => {
    const label = newName.trim() || 'My profile';
    const id =
      label
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '') || 'my-profile';
    if (findProfile(state, id)) {
      toast.add({ title: `Profile “${id}” already exists` });
      return;
    }
    // Snapshot the resolved stack + user overrides into folder layers by kind.
    const resolved = { ...resolveStack(state) };
    const current = values();
    const byKind = snapshotProfileLayers(resolved, current);
    const profile: ProfileFolder = {
      manifest: {
        id,
        label,
        description: 'Saved from current theme stack.',
        stack: [...THEME_LAYER_KINDS],
      },
      layers: Object.fromEntries(
        THEME_LAYER_KINDS.map((kind) => [
          kind,
          { kind, label: `${label} ${kind}`, settings: byKind[kind] },
        ]),
      ) as ProfileFolder['layers'],
    };
    const next: ProfileState = {
      ...state,
      userProfiles: [...state.userProfiles, profile],
      // The new profile starts with the current settings as its own.
      settingsByProfile: {
        ...state.settingsByProfile,
        [id]: snapshotProfileSettings(current, resolved),
      },
    };
    persistState(next);
    setNewName('');
    if (
      !celebrateMilestone({
        id: 'profile-saved',
        title: t('panelStates.profileSavedTitle'),
        description: t('panelStates.profileSavedBody'),
      })
    ) {
      toast.add(buildSuccessToast({ title: `Saved profile ${label}` }));
    }
  };

  const duplicateProfile = (profile: ProfileFolder) => {
    const id = `${profile.manifest.id}-copy`;
    if (findProfile(state, id)) return;
    const copy: ProfileFolder = {
      manifest: { ...profile.manifest, id, label: `${profile.manifest.label} copy` },
      layers: structuredClone(profile.layers),
    };
    const sourceBucket = state.settingsByProfile[profile.manifest.id];
    persistState({
      ...state,
      userProfiles: [...state.userProfiles, copy],
      settingsByProfile: sourceBucket
        ? { ...state.settingsByProfile, [id]: structuredClone(sourceBucket) }
        : state.settingsByProfile,
    });
  };

  const deleteProfile = (profileId: string) => {
    const previous = state;
    const label =
      state.userProfiles.find((p) => p.manifest.id === profileId)?.manifest.label ?? profileId;
    const settingsByProfile = { ...state.settingsByProfile };
    delete settingsByProfile[profileId];
    persistState({
      ...state,
      userProfiles: state.userProfiles.filter((p) => p.manifest.id !== profileId),
      settingsByProfile,
      // Deleting the active profile falls back to the no-profile bucket.
      ...(state.activeProfileId === profileId
        ? { activeProfileId: null, stack: [], base: {} }
        : {}),
    });
    toast.add(
      buildSuccessToast({
        title: t('panelStates.profileDeleted', { label }),
        undoLabel: t('panelStates.undo'),
        onUndo: () => persistState(previous),
      }),
    );
  };

  const setExtends = async (profile: ProfileFolder, parentId: string | null) => {
    const userProfiles = state.userProfiles.map((entry) =>
      entry.manifest.id === profile.manifest.id
        ? { ...entry, manifest: { ...entry.manifest, extends: parentId ?? undefined } }
        : entry,
    );
    const next: ProfileState = { ...state, userProfiles };
    if (state.activeProfileId !== profile.manifest.id) {
      persistState(next);
      return;
    }
    // Active profile: re-apply its expanded stack as a stack edit
    // within its own settings bucket.
    await ensureAllBuiltinProfiles();
    const patch = stackPatch(values(), next, expandedProfileStack(next, profile.manifest.id));
    persistState(patch['appearance.profileState'] as ProfileState, patch);
  };

  const exportProfile = (profile: ProfileFolder) => {
    const files = Object.fromEntries(
      Object.entries(profileFolderFiles(profile)).map(([name, text]) => [
        `${profile.manifest.id}/${name}`,
        text,
      ]),
    );
    const url = URL.createObjectURL(zipFiles(files));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${profile.manifest.id}-profile.zip`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportCodeProfile = (profile: ProfileFolder) => {
    const snapshot = state.settingsByProfile[profile.manifest.id] ?? {};
    const text = serializeCodeProfile(
      codeProfileFromProfile(profile, snapshot, /Mac|iPhone|iPad/.test(navigator.platform)),
    );
    const url = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${profile.manifest.id}.code-profile`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const importCodeProfile = async (file: File) => {
    const parsed = parseCodeProfile(await file.text());
    if (!parsed.ok) {
      toast.add({ title: 'No profile imported', description: parsed.error });
      return;
    }
    const imported = profileFromCodeProfile(parsed.profile);
    const profile = parseProfileFolder(imported.profile);
    if (!profile) {
      toast.add({ title: 'No profile imported', description: 'Profile could not be read.' });
      return;
    }
    const next: ProfileState = {
      ...state,
      userProfiles: [
        ...state.userProfiles.filter((entry) => entry.manifest.id !== profile.manifest.id),
        profile,
      ],
      settingsByProfile: {
        ...state.settingsByProfile,
        [profile.manifest.id]: imported.settings,
      },
    };
    persistState(next);
    toast.add({
      title: `Imported profile ${profile.manifest.label}`,
      description: imported.notes.join(' ') || 'VS Code .code-profile imported.',
    });
  };

  const importFiles = async (files: Record<string, string>) => {
    const profile = profileFromFiles(files);
    const parsed = profile ? parseProfileFolder(profile) : null;
    const report = buildProfileImportReport({
      files,
      profile: parsed,
      existingIds: state.userProfiles.map((entry) => entry.manifest.id),
    });
    if (!parsed) {
      toast.add({ title: 'No profile imported', description: report.summary });
      return;
    }
    const next: ProfileState = {
      ...state,
      userProfiles: [
        ...state.userProfiles.filter((p) => p.manifest.id !== parsed.manifest.id),
        parsed,
      ],
    };
    persistState(next);
    toast.add({ title: `Imported profile ${parsed.manifest.label}`, description: report.summary });
  };

  const onZip = async (file: File | undefined) => {
    if (!file) return;
    try {
      // A single theme file (.json/.theme/.itermcolors) imports directly;
      // only .zip goes through the unzip path.
      if (file.name.toLowerCase().endsWith('.code-profile')) {
        await importCodeProfile(file);
        return;
      }
      const files = file.name.toLowerCase().endsWith('.zip')
        ? await unzipFiles(file)
        : { [file.name]: await file.text() };
      await importFiles(files);
    } catch (error) {
      toast.add({
        title: 'Import failed',
        description: error instanceof Error ? error.message : '',
      });
    }
  };

  const onFolder = async (list: FileList | null) => {
    if (!list) return;
    const files: Record<string, string> = {};
    for (const file of Array.from(list)) {
      if (/\.(json|theme|itermcolors)$/i.test(file.name)) files[file.name] = await file.text();
    }
    await importFiles(files);
  };

  const customIcons = parseCustomIcons(values()['appearance.customIcons']);
  const onSvg = async (file: File | undefined) => {
    if (!file) return;
    const svg = sanitizeSvg(await file.text());
    if (!svg.includes('<svg')) {
      toast.add({ title: 'Not an SVG file' });
      return;
    }
    const id = file.name
      .replace(/\.svg$/i, '')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-');
    updateSettingsValues({
      'appearance.customIcons': [
        ...customIcons.filter((entry) => entry.id !== id),
        { id, name: file.name, svg },
      ],
    });
    toast.add({ title: `Custom icon ${id} added`, description: `Map it as custom:${id}` });
  };

  const onIconPack = async (list: FileList | null) => {
    if (!list || list.length === 0) return;
    const files = (
      await Promise.all(
        Array.from(list).map(async (file) => {
          if (/\.zip$/i.test(file.name)) {
            const entries = await unzipFiles(file);
            return Object.entries(entries).map(([name, text]) => ({ name, text }));
          }
          const text = /\.(woff2?|ttf|otf)$/i.test(file.name)
            ? await new Promise<string>((resolve, reject) => {
                const reader = new FileReader();
                reader.onload = () =>
                  resolve(
                    String(reader.result).replace(
                      /^data:[^;]*/,
                      `data:font/${file.name.split('.').pop()?.toLowerCase() === 'woff2' ? 'woff2' : file.name.split('.').pop()?.toLowerCase() === 'woff' ? 'woff' : 'sfnt'}`,
                    ),
                  );
                reader.onerror = () => reject(reader.error);
                reader.readAsDataURL(file);
              })
            : await file.text();
          return [{ name: file.webkitRelativePath || file.name, text }];
        }),
      )
    ).flat();
    const pack = parseIconPack(files);
    if (!pack) {
      toast.add({
        title: 'No icon pack found',
        description:
          'Select a Dockflow icon pack JSON, or a VS Code file/product icon theme JSON together with its SVG files.',
      });
      return;
    }
    const current = values();
    updateSettingsValues(
      mergeIconPack(
        {
          customIcons: current['appearance.customIcons'],
          panelIconMappings: current['appearance.panelIconMappings'],
          fileIconMappings: current['appearance.fileIconMappings'],
          vscodeIconThemeDocuments: current['appearance.vscodeIconThemeDocuments'],
        },
        pack,
      ),
    );
    const mappings = Object.keys(pack.panelMappings).length + Object.keys(pack.fileMappings).length;
    toast.add({
      title: `Imported icon pack ${pack.label}`,
      description: `${pack.icons.length} icons, ${mappings} mappings${
        pack.missingAssets && pack.missingAssets.length > 0
          ? `, ${pack.missingAssets.length} missing assets (definitions preserved)`
          : ''
      }${
        pack.preserved && pack.preserved.length > 0
          ? `, ${pack.preserved.length} preserved for re-export`
          : ''
      }${pack.skipped.length > 0 ? `, ${pack.skipped.length} skipped (${pack.skipped[0]})` : ''}`,
    });
  };

  const exportIconPack = () => {
    const current = values();
    const pack = buildIconPack({
      customIcons: current['appearance.customIcons'],
      panelIconMappings: current['appearance.panelIconMappings'],
      fileIconMappings: current['appearance.fileIconMappings'],
    });
    const url = URL.createObjectURL(
      new Blob([`${JSON.stringify(pack, null, 2)}\n`], { type: 'application/json' }),
    );
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'dockflow-icon-pack.json';
    anchor.click();
    URL.revokeObjectURL(url);
  };

  const exportVsCodeIconTheme = (kind: 'file' | 'product') => {
    const current = values();
    const documents = parseVsCodeIconThemeDocuments(current['appearance.vscodeIconThemeDocuments']);
    const serialized =
      kind === 'file'
        ? serializeVsCodeFileIconTheme({
            customIcons: current['appearance.customIcons'],
            fileIconMappings: current['appearance.fileIconMappings'],
            preserved: documents.file,
          })
        : serializeVsCodeProductIconTheme({
            customIcons: current['appearance.customIcons'],
            panelIconMappings: current['appearance.panelIconMappings'],
            preserved: documents.product,
          });
    const files: Record<string, string> = {
      [`dockflow-${kind}-icon-theme.json`]: `${JSON.stringify(serialized.document, null, 2)}\n`,
    };
    for (const asset of serialized.assets) files[asset.path] = asset.text;
    const url = URL.createObjectURL(zipFiles(files));
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `dockflow-${kind}-icon-theme.zip`;
    anchor.click();
    URL.revokeObjectURL(url);
    toast.add({
      title: `Exported VS Code ${kind} icon theme`,
      description:
        serialized.warnings && serialized.warnings.length > 0
          ? serialized.warnings.join('; ')
          : serialized.dockflowOnly.length > 0
            ? `${serialized.dockflowOnly.length} Dockflow-only mappings kept in the dockflow extension object`
            : 'Opens in VS Code; re-imports losslessly here',
    });
  };

  const applyMapping = () => {
    const target = mapTarget.trim().toLowerCase();
    const icon = mapIcon.trim();
    if (!target || !icon) return;
    const key =
      mapScope === 'panel' ? 'appearance.panelIconMappings' : 'appearance.fileIconMappings';
    const current = (values()[key] as Record<string, unknown>) ?? {};
    updateSettingsValues({
      [key]: { ...current, [target]: mapColor ? { icon, color: mapColor } : icon },
    });
    toast.add({ title: `Mapped ${target} → ${icon}` });
  };

  const query = iconQuery.trim().toLowerCase();
  const brandMatches = Object.entries(BRAND_ICONS).filter(
    ([name, icon]) => !query || name.includes(query) || icon.title.toLowerCase().includes(query),
  );
  const panelMatches = PANEL_ICON_NAMES.filter((name) => !query || name.includes(query));

  return (
    <div className="box-border w-full min-w-0 max-w-5xl space-y-8 px-6 pt-5 pb-10">
      <SurfaceIntro id="theme-stack" />
      <div className="flex justify-end">
        <Button size="sm" variant="outline" onClick={() => setVersionHistoryOpen(true)}>
          {t('dataLoss.versionHistory')}
        </Button>
      </div>
      <VersionHistoryDialog
        open={versionHistoryOpen}
        onOpenChange={setVersionHistoryOpen}
        surface="profile"
        id="active"
        onRestore={(entry) => {
          if (entry.payload && typeof entry.payload === 'object') {
            updateSettingsValues(entry.payload as Record<string, unknown>);
          }
        }}
      />
      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">Profiles</h3>
          <p className="text-sm text-muted-foreground">
            A profile is a folder of JSONs (layout, colour, UI icons, file icons, context menu,
            keybindings) applied as a stack; a user profile can extend another profile, whose layers
            stack first. Settings are per profile: switching restores each profile's own settings,
            and tweaks never leak across profiles.
          </p>
        </div>
        <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
          {profiles.map((profile) => {
            const active = state.activeProfileId === profile.manifest.id;
            const modified =
              active &&
              JSON.stringify(state.stack) !==
                JSON.stringify(expandedProfileStack(state, profile.manifest.id));
            return (
              <div
                key={profile.manifest.id}
                className={cn(
                  'space-y-2 rounded-lg border border-border p-3',
                  active && 'border-primary bg-accent/40',
                )}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-sm font-medium">{profile.manifest.label}</span>
                  <span className="text-caption text-muted-foreground">
                    {profile.builtin ? 'built-in' : 'user'}
                    {active ? ' · active' : ''}
                    {modified ? ' · modified' : ''}
                  </span>
                </div>
                <p className="min-h-8 text-xs text-muted-foreground">
                  {profile.manifest.description}
                  {profile.manifest.extends
                    ? ` Extends ${findProfile(state, profile.manifest.extends)?.manifest.label ?? profile.manifest.extends}.`
                    : ''}
                </p>
                {(() => {
                  const swatches = profilePreviewSwatches(profile.layers.color?.settings);
                  return swatches.length > 0 ? (
                    <div
                      className="flex overflow-hidden rounded-md border border-border"
                      role="img"
                      aria-label={`${profile.manifest.label} colour preview: ${swatches
                        .map((swatch) => `${swatch.label} ${swatch.value}`)
                        .join(', ')}`}
                    >
                      {swatches.map((swatch) => (
                        <Tip key={swatch.label} content={`${swatch.label}: ${swatch.value}`}>
                          <span className="h-5 flex-1" style={{ background: swatch.value }} />
                        </Tip>
                      ))}
                    </div>
                  ) : null;
                })()}
                {!profile.builtin ? (
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">Extends</span>
                    <Select
                      value={profile.manifest.extends ?? '__none__'}
                      onValueChange={(value) =>
                        value && void setExtends(profile, value === '__none__' ? null : value)
                      }
                    >
                      <SelectTrigger className="h-7 flex-1 text-xs">
                        <SelectValue />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="__none__">No parent</SelectItem>
                        {profiles
                          .filter(
                            (candidate) =>
                              !profileChain(state, candidate.manifest.id).some(
                                (entry) => entry.manifest.id === profile.manifest.id,
                              ),
                          )
                          .map((candidate) => (
                            <SelectItem key={candidate.manifest.id} value={candidate.manifest.id}>
                              {candidate.manifest.label}
                            </SelectItem>
                          ))}
                      </SelectContent>
                    </Select>
                  </div>
                ) : null}
                <div className="flex flex-wrap gap-1">
                  <Button
                    size="sm"
                    variant={active ? 'secondary' : 'default'}
                    onClick={() => activate(profile.manifest.id)}
                  >
                    {active ? 'Reapply' : 'Apply'}
                  </Button>
                  <Tip content="Export as zip folder">
                    <Button size="sm" variant="ghost" onClick={() => exportProfile(profile)}>
                      <Download className="size-3.5" /> Zip
                    </Button>
                  </Tip>
                  <Tip content="Export as VS Code .code-profile">
                    <Button size="sm" variant="ghost" onClick={() => exportCodeProfile(profile)}>
                      <Download className="size-3.5" /> .code-profile
                    </Button>
                  </Tip>
                  <Button size="sm" variant="ghost" onClick={() => duplicateProfile(profile)}>
                    Duplicate
                  </Button>
                  {!profile.builtin ? (
                    <Button
                      size="sm"
                      variant="ghost"
                      onClick={() => deleteProfile(profile.manifest.id)}
                    >
                      Delete
                    </Button>
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Input
            value={newName}
            onChange={(event) => setNewName(event.target.value)}
            placeholder="New profile name"
            className="w-52"
          />
          <Button size="sm" variant="outline" onClick={saveCurrentAsProfile}>
            <Plus className="size-3.5" /> Save current stack as profile
          </Button>
          <Button size="sm" variant="outline" onClick={() => zipInput.current?.click()}>
            <Upload className="size-3.5" /> Import profile / theme file
          </Button>
          <Button size="sm" variant="outline" onClick={() => folderInput.current?.click()}>
            <Upload className="size-3.5" /> Import folder
          </Button>
          <input
            ref={zipInput}
            type="file"
            accept=".zip,.json,.theme,.itermcolors,.code-profile,application/zip,application/json"
            className="hidden"
            onChange={(event) => void onZip(event.target.files?.[0])}
          />
          <input
            ref={folderInput}
            type="file"
            className="hidden"
            {...{ webkitdirectory: '' }}
            onChange={(event) => void onFolder(event.target.files)}
          />
        </div>
      </section>

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">Theme stack</h3>
          <p className="text-sm text-muted-foreground">
            Ordered layers; later overrides earlier per key. Mix e.g. VS Code layout with Claude
            colour. Stack edits belong to the active profile; your tweaks win on top within it.
          </p>
        </div>
        {state.stack.length === 0 ? (
          <p className="text-sm text-muted-foreground">No stack active — apply a profile above.</p>
        ) : (
          <div className="grid gap-1">
            {state.stack.map((ref, index) => {
              const profile = findProfile(state, ref.profileId);
              const doc = profile?.layers[ref.kind];
              return (
                <div
                  key={`${ref.profileId}-${ref.kind}-${state.stack.slice(0, index).filter((e) => e.profileId === ref.profileId && e.kind === ref.kind).length}`}
                  className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
                >
                  <span className="w-6 text-xs text-muted-foreground">{index + 1}</span>
                  <span className="min-w-0 flex-1 truncate text-sm">
                    {doc?.label ?? `${ref.profileId} ${ref.kind}`}
                    <span className="text-muted-foreground">
                      {' '}
                      · {ref.kind} · {ref.profileId}
                    </span>
                  </span>
                  <Switch
                    checked={ref.enabled}
                    onCheckedChange={(enabled) =>
                      applyStack(
                        state.stack.map((entry, i) =>
                          i === index ? { ...entry, enabled } : entry,
                        ),
                      )
                    }
                  />
                  <Button
                    size="icon"
                    aria-label="Move layer up"
                    variant="ghost"
                    className="size-7"
                    disabled={index === 0}
                    onClick={() => moveLayer(index, -1)}
                  >
                    <ArrowUp className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    aria-label="Move layer down"
                    variant="ghost"
                    className="size-7"
                    disabled={index === state.stack.length - 1}
                    onClick={() => moveLayer(index, 1)}
                  >
                    <ArrowDown className="size-3.5" />
                  </Button>
                  <Button
                    size="icon"
                    aria-label="Remove layer"
                    variant="ghost"
                    className="size-7"
                    onClick={() => applyStack(state.stack.filter((_, i) => i !== index))}
                  >
                    <X className="size-3.5" />
                  </Button>
                </div>
              );
            })}
          </div>
        )}
        <AddLayerRow
          profiles={profiles}
          onAdd={(profileId, kind) =>
            applyStack([...state.stack, { profileId, kind, enabled: true }])
          }
        />
        {state.stack.length > 0 ? (
          <Button size="sm" variant="ghost" onClick={clearStack}>
            <RotateCcw className="size-3.5" /> Clear stack
          </Button>
        ) : null}
      </section>

      <ProfileDiffView profiles={profiles} state={state} />

      <section className="space-y-3">
        <div>
          <h3 className="text-sm font-medium">Icons</h3>
          <p className="text-sm text-muted-foreground">
            Search packs, map panel/file-type/extension/filename to an icon (name, brand:slug or
            custom:id) with optional colour, upload a custom SVG, or import an icon pack — a
            Dockflow pack JSON, or a VS Code file/product icon theme JSON selected together with its
            SVG files. Export writes the current icons and mappings as a Dockflow pack.
          </p>
        </div>
        <div className="relative max-w-sm">
          <Search className="absolute top-1/2 start-2 size-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={iconQuery}
            onChange={(event) => setIconQuery(event.target.value)}
            placeholder="Search icons…"
            className="ps-8"
          />
        </div>
        <div className="flex flex-wrap gap-1">
          {panelMatches.map((name) => {
            const Icon = PANEL_ICONS[PANEL_IDS.find((id) => id === name) ?? 'files'];
            return (
              <Button
                variant="outline"
                size="sm"
                key={name}
                type="button"
                className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
                onClick={() => setMapIcon(name)}
              >
                <Icon className="size-4" /> {name}
              </Button>
            );
          })}
          {brandMatches.map(([name, icon]) => (
            <Button
              variant="outline"
              size="sm"
              key={name}
              type="button"
              className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
              onClick={() => setMapIcon(`brand:${name}`)}
            >
              <BrandIcon icon={icon} /> brand:{name}
            </Button>
          ))}
          {customIcons
            .filter((entry) => !query || entry.id.includes(query))
            .map((entry) => (
              <Button
                variant="outline"
                size="sm"
                key={entry.id}
                type="button"
                className="flex items-center gap-1.5 rounded-md border border-border px-2 py-1 text-xs hover:bg-accent"
                onClick={() => setMapIcon(`custom:${entry.id}`)}
              >
                <CustomSvgIcon svg={entry.svg} /> custom:{entry.id}
              </Button>
            ))}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Select value={mapScope} onValueChange={(v) => v && setMapScope(v as 'panel' | 'file')}>
            <SelectTrigger className="w-32">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="panel">Panel</SelectItem>
              <SelectItem value="file">File / ext</SelectItem>
            </SelectContent>
          </Select>
          {mapScope === 'panel' ? (
            <Select value={mapTarget} onValueChange={(v) => v && setMapTarget(v)}>
              <SelectTrigger className="w-44">
                <SelectValue placeholder="Panel…" />
              </SelectTrigger>
              <SelectContent>
                {PANEL_IDS.map((id) => (
                  <SelectItem key={id} value={id}>
                    {panelTitle(id)} ({id})
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          ) : (
            <Input
              value={mapTarget}
              onChange={(e) => setMapTarget(e.target.value)}
              placeholder="ext or filename (ts, package.json)"
              className="w-52"
            />
          )}
          <Input
            value={mapIcon}
            onChange={(e) => setMapIcon(e.target.value)}
            placeholder="icon name / brand:slug / custom:id"
            className="w-60"
          />
          <Input
            value={mapColor}
            onChange={(e) => setMapColor(e.target.value)}
            placeholder="colour (optional)"
            className="w-36"
          />
          <Button size="sm" onClick={applyMapping}>
            Apply mapping
          </Button>
          <Button size="sm" variant="outline" onClick={() => svgInput.current?.click()}>
            <Upload className="size-3.5" /> Upload SVG icon
          </Button>
          <input
            ref={svgInput}
            type="file"
            accept=".svg,image/svg+xml"
            className="hidden"
            onChange={(event) => void onSvg(event.target.files?.[0])}
          />
          <Button size="sm" variant="outline" onClick={() => packInput.current?.click()}>
            <Upload className="size-3.5" /> Import icon pack
          </Button>
          <Button size="sm" variant="outline" onClick={exportIconPack}>
            <Download className="size-3.5" /> Export icon pack
          </Button>
          <Button size="sm" variant="outline" onClick={() => exportVsCodeIconTheme('file')}>
            <Download className="size-3.5" /> Export VS Code file icons
          </Button>
          <Button size="sm" variant="outline" onClick={() => exportVsCodeIconTheme('product')}>
            <Download className="size-3.5" /> Export VS Code product icons
          </Button>
          <input
            ref={packInput}
            type="file"
            multiple
            accept=".json,.svg,.zip,application/json,image/svg+xml,application/zip"
            className="hidden"
            onChange={(event) => void onIconPack(event.target.files)}
          />
        </div>
      </section>
    </div>
  );
}
