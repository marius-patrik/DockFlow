import { useMutation, useQuery } from '@tanstack/react-query';
import { cn } from 'cn';
import { Pin, PinOff, Save } from 'lucide-react';
import { lazy, memo, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, RotateCcw, Search, Settings, X } from '@/components/AnimatedIcon';
import { PanelLoading } from '@/components/PanelStates';
import { PANEL_ICONS } from '@/components/panel-icons';
import { Tip } from '@/components/Tip';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  Field,
  FieldContent,
  FieldDescription,
  FieldError,
  FieldGroup,
  FieldLabel,
  FieldLegend,
  FieldSet,
} from '@/components/ui/field';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { ScrollArea } from '@/components/ui/scroll-area';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { Separator } from '@/components/ui/separator';
import { Slider } from '@/components/ui/slider';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { currentAccountEpoch, isCurrentAccount } from '@/lib/account-epoch';
import { useSession } from '@/lib/auth-client';
import { dangerousSettingChange } from '@/lib/dangerous-setting/dangerous-setting-change';
import { findDuplicateBindings } from '@/lib/keybinding-conflict/find-duplicate-bindings';
import {
  type BindingConflictResolution,
  resolveBindingConflict,
} from '@/lib/keybinding-conflict/resolve-binding-conflict';
import {
  bindingFor,
  bindingFromEvent,
  conflictsFor,
  formatBinding,
  getBindingOverrides,
  isOverridden,
  listCommands,
  setKeybindingCapture,
  useKeybindingsVersion,
} from '@/lib/keybindings';
import { PANEL_IDS, panelTitle } from '@/lib/layout';
import { useOmnibarContribution } from '@/lib/omnibar';
import {
  consumePendingSettingsField,
  SETTINGS_FIELD_EVENT,
  type SettingsFieldRequest,
} from '@/lib/palette/settings-field-request';
import { PINNED_PLACEMENTS } from '@/lib/pinned-placement';
import {
  ALL_FIELDS,
  applySettings,
  defaultValues,
  getSettingsValues,
  loadLocalSettings,
  mergeWithDefaults,
  SETTINGS_SCHEMA,
  type SettingField,
  type SettingsValues,
  saveLocalSettings,
  updateSettingsValues,
  useSetting,
  validateSettings,
} from '@/lib/settings';
import {
  noteSettingsServerUpdatedAt,
  settingsSaveQueue,
  settingsServerUpdatedAt,
} from '@/lib/settings-save-queue';
import { findProfile, parseProfileState } from '@/lib/theme-stack';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { useAppStore } from '@/store/app-store';

/**
 * Heavy sub-views are code-split out of the Settings chunk so opening the
 * panel only loads the form: Monaco (via `@/lib/monaco`, which imports the
 * full monaco-editor) is only needed for the JSON tab, the theme editor
 * mounts ~128 variable rows, and the colour picker pulls react-colorful.
 * Nav hover/focus prefetches them so the click still feels instant.
 */
const ThemeEditor = lazy(() =>
  import('@/components/ThemeEditor').then((module) => ({ default: module.ThemeEditor })),
);
const ColorPicker = lazy(() =>
  import('@/components/ColorPicker').then((module) => ({ default: module.ColorPicker })),
);
const JsonValuesView = lazy(async () => {
  const [{ default: Editor }, { useMonacoOptions, useMonacoTheme }] = await Promise.all([
    import('@monaco-editor/react'),
    import('@/lib/monaco'),
  ]);
  return {
    default: function JsonValuesView({ values }: { values: SettingsValues }) {
      const monacoTheme = useMonacoTheme();
      const monacoOptions = useMonacoOptions({ readOnly: true });
      return (
        <Editor
          language="json"
          theme={monacoTheme}
          value={JSON.stringify(values, null, 2)}
          options={monacoOptions}
        />
      );
    },
  };
});
const ProfileStackEditor = lazy(() =>
  import('@/components/ProfileStackEditor').then((module) => ({
    default: module.ProfileStackEditor,
  })),
);
const ContextMenuEditor = lazy(() =>
  import('@/components/ContextMenuEditor').then((module) => ({
    default: module.ContextMenuEditor,
  })),
);
const HostAccessAdmin = lazy(() =>
  import('@/components/HostAccessAdmin').then((module) => ({
    default: module.HostAccessAdmin,
  })),
);
const LanguageServersSettings = lazy(() =>
  import('@/components/LanguageServersSettings').then((module) => ({
    default: module.LanguageServersSettings,
  })),
);
const prefetchLanguageServers = () => void import('@/components/LanguageServersSettings');
const prefetchThemeEditor = () => void import('@/components/ThemeEditor');
const prefetchContextMenuEditor = () => void import('@/components/ContextMenuEditor');
const prefetchProfileEditor = () => void import('@/components/ProfileStackEditor');
const prefetchJsonView = () => {
  void import('@monaco-editor/react');
  void import('@/lib/monaco');
};

function ViewFallback({ label }: { label: string }) {
  return <PanelLoading label={label} />;
}

/**
 * Settings panel: the form is rendered dynamically from `settings.json`
 * (project root). Values persist in localStorage instantly and, when
 * signed in, per-account in Postgres via the `settings` tRPC router.
 * On sign-in the newer copy (by updatedAt) wins.
 */
export function SettingsPanel() {
  const { t } = useTranslation();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const adminStatus = useQuery({
    ...trpc.admin.status.queryOptions(),
    enabled: Boolean(session),
  });
  const [initial] = useState(loadLocalSettings);
  const [values, setValues] = useState<SettingsValues>(initial.values);
  const [savedValues, setSavedValues] = useState<SettingsValues>(initial.values);
  const [localUpdatedAt, setLocalUpdatedAt] = useState<string | null>(initial.updatedAt);
  const [sectionId, setSectionId] = useState(SETTINGS_SCHEMA.sections[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState(() => {
    try {
      const pending = sessionStorage.getItem('dockflow.pendingSettingsTab');
      if (pending) sessionStorage.removeItem('dockflow.pendingSettingsTab');
      return pending ?? 'form';
    } catch {
      return 'form';
    }
  });
  // Command deep-links (general.keybindings / general.select-theme).
  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail) setTab(detail);
    };
    window.addEventListener('dockflow:settings-tab', onTab);
    return () => window.removeEventListener('dockflow:settings-tab', onTab);
  }, []);
  const [searchOpen, setSearchOpen] = useState(false);
  // A change entering a field's dangerous value, held until the user
  // confirms the consequence (docs/plans/ux-phase9.md).
  const [pendingDanger, setPendingDanger] = useState<{
    field: SettingField;
    value: unknown;
    consequence: string;
  } | null>(null);
  const serverAppliedFor = useRef<string | null>(null);
  const formAccountRef = useRef<string | null | undefined>(undefined);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Settings are per profile: name the active profile, and reload the
  // form when a switch (palette, account menu, Profiles editor) swaps
  // the live values under this panel, so a stale form can never persist
  // one profile's values into another.
  const rawProfileState = useSetting<unknown>('appearance.profileState');
  const profileState = useMemo(() => parseProfileState(rawProfileState), [rawProfileState]);
  const activeProfileLabel = profileState.activeProfileId
    ? (findProfile(profileState, profileState.activeProfileId)?.manifest.label ??
      profileState.activeProfileId)
    : null;
  const formProfileRef = useRef<string | null | undefined>(undefined);
  useEffect(() => {
    const active = profileState.activeProfileId;
    if (formProfileRef.current === undefined) {
      formProfileRef.current = active;
      return;
    }
    if (formProfileRef.current === active) return;
    formProfileRef.current = active;
    if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
    const live = mergeWithDefaults(getSettingsValues());
    setValues(live);
    setSavedValues(live);
  }, [profileState.activeProfileId]);

  const errors = useMemo(() => validateSettings(values), [values]);
  const defaults = useMemo(defaultValues, []);
  const isModified = useCallback(
    (key: string) => JSON.stringify(values[key]) !== JSON.stringify(defaults[key]),
    [values, defaults],
  );
  const dirty = useMemo(() => {
    if (values === savedValues) return false;
    const keys = new Set([...Object.keys(values), ...Object.keys(savedValues)]);
    for (const key of keys) {
      const current = values[key];
      const saved = savedValues[key];
      if (Object.is(current, saved)) continue;
      const bothObjects =
        current !== null &&
        saved !== null &&
        typeof current === 'object' &&
        typeof saved === 'object';
      if (!bothObjects || JSON.stringify(current) !== JSON.stringify(saved)) return true;
    }
    return false;
  }, [values, savedValues]);
  const autosave = values['general.autosave'] !== false;

  const serverSettings = useQuery({
    ...trpc.settings.get.queryOptions(),
    enabled: Boolean(session),
  });

  const saveMutation = useMutation(trpc.settings.save.mutationOptions());

  // biome-ignore lint/correctness/useExhaustiveDependencies: mutation object identity is not a real dependency
  const persist = useCallback(
    async (rawNext: SettingsValues, notify: boolean) => {
      const extras = getSettingsValues();
      const next = {
        ...rawNext,
        'general.pinnedPanels': extras['general.pinnedPanels'],
        'keybindings.overrides': extras['keybindings.overrides'],
        'appearance.themeVars': extras['appearance.themeVars'],
        'appearance.profileState': extras['appearance.profileState'],
        'appearance.panelIconMappings': extras['appearance.panelIconMappings'],
        'appearance.fileIconMappings': extras['appearance.fileIconMappings'],
        'appearance.customIcons': extras['appearance.customIcons'],
        'general.contextMenu': extras['general.contextMenu'],
        'general.shellLayout': extras['general.shellLayout'] ?? null,
      };
      const updatedAt = new Date().toISOString();
      saveLocalSettings(next, updatedAt);
      setLocalUpdatedAt(updatedAt);
      setValues(next);
      setSavedValues(next);
      applySettings(next);
      if (session) {
        const epoch = currentAccountEpoch();
        const userId = session.user.id;
        settingsSaveQueue.enqueue(async () => {
          if (!isCurrentAccount(epoch)) return;
          const result = await saveMutation.mutateAsync({
            data: next,
            baseUpdatedAt: settingsServerUpdatedAt() ?? undefined,
          });
          noteSettingsServerUpdatedAt(result.updatedAt);
          if (!isCurrentAccount(epoch)) return;
          saveLocalSettings(next, result.updatedAt, userId);
          setLocalUpdatedAt(result.updatedAt);
        });
        try {
          await settingsSaveQueue.flush();
          if (notify)
            toast.add({ title: 'Settings saved', description: 'Synced to your account.' });
        } catch (error) {
          toast.add({
            title: 'Saved locally only',
            description: error instanceof Error ? error.message : 'Server save failed',
          });
        }
      } else if (notify) {
        toast.add({ title: 'Settings saved', description: 'Stored in this browser.' });
      }
    },
    // saveMutation is stable enough for this panel's lifetime
    [session],
  );

  // Account switch: the form reloads that account's own local mirror, so
  // the previous account's values never render or persist into this one.
  useEffect(() => {
    const userId = session?.user.id ?? null;
    if (formAccountRef.current === userId) return;
    if (formAccountRef.current === undefined && !userId) {
      formAccountRef.current = null;
      return;
    }
    formAccountRef.current = userId;
    const local = loadLocalSettings(userId);
    setValues(local.values);
    setSavedValues(local.values);
    setLocalUpdatedAt(local.updatedAt);
    serverAppliedFor.current = null;
  }, [session]);

  // On sign-in: server copy wins if newer than the local copy.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once per signed-in user; values/localUpdatedAt read at merge time only
  useEffect(() => {
    if (!session || !serverSettings.data) return;
    if (serverAppliedFor.current === session.user.id) return;
    serverAppliedFor.current = session.user.id;
    const { data, updatedAt } = serverSettings.data;
    noteSettingsServerUpdatedAt(updatedAt);
    if (data && updatedAt && (!localUpdatedAt || updatedAt > localUpdatedAt)) {
      const merged = mergeWithDefaults(data);
      setValues(merged);
      setSavedValues(merged);
      saveLocalSettings(merged, updatedAt);
      setLocalUpdatedAt(updatedAt);
      applySettings(merged);
    } else if (localUpdatedAt && (!updatedAt || localUpdatedAt > updatedAt)) {
      // Local copy is newer (e.g. edited signed-out): push it up.
      void persist(values, false);
    }
  }, [session, serverSettings.data]);

  // Refs mirror the latest state so `updateValue` can stay referentially
  // stable: memoized field controls then only re-render when their own
  // value/error changes, not on every keystroke elsewhere in the form.
  const valuesRef = useRef(values);
  const autosaveRef = useRef(autosave);
  const persistRef = useRef(persist);
  useEffect(() => {
    valuesRef.current = values;
    autosaveRef.current = autosave;
    persistRef.current = persist;
  }, [values, autosave, persist]);

  const applyValue = useCallback((key: string, value: unknown) => {
    const next = { ...valuesRef.current, [key]: value };
    valuesRef.current = next;
    setValues(next);
    applySettings(next);
    if (autosaveRef.current || key === 'general.autosave') {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = setTimeout(() => {
        if (Object.keys(validateSettings(next)).length === 0) void persistRef.current(next, false);
      }, 600);
    }
  }, []);

  // Entering a dangerous value asks first with the consequence copy;
  // every other change applies immediately (docs/plans/ux-phase9.md).
  const updateValue = useCallback(
    (key: string, value: unknown) => {
      const field = ALL_FIELDS.find((candidate) => candidate.key === key);
      const danger = field ? dangerousSettingChange(field, valuesRef.current[key], value) : null;
      if (field && danger) {
        setPendingDanger({ field, value, consequence: danger.consequence });
        return;
      }
      applyValue(key, value);
    },
    [applyValue],
  );

  const resetField = useCallback(
    (key: string) => updateValue(key, defaultValues()[key]),
    [updateValue],
  );

  const resetSection = (sectionFields: SettingField[]) => {
    const defaults = defaultValues();
    const next = { ...values };
    for (const field of sectionFields) next[field.key] = defaults[field.key];
    setValues(next);
    if (autosave) void persist(next, true);
  };

  const resetAll = () => {
    const defaults = defaultValues();
    setValues(defaults);
    if (autosave) void persist(defaults, true);
  };

  const query = search.trim().toLowerCase();
  const visibleSections = useMemo(
    () =>
      SETTINGS_SCHEMA.sections
        .map((section) => ({
          ...section,
          fields:
            query &&
            !section.title.toLowerCase().includes(query) &&
            !(section.description ?? '').toLowerCase().includes(query)
              ? section.fields.filter(
                  (field) =>
                    field.label.toLowerCase().includes(query) ||
                    field.key.toLowerCase().includes(query) ||
                    (field.description ?? '').toLowerCase().includes(query),
                )
              : section.fields,
        }))
        .filter((section) => section.fields.length > 0),
    [query],
  );
  const activeSection = query
    ? null
    : (visibleSections.find((section) => section.id === sectionId) ?? visibleSections[0]);
  const sectionsToRender = query ? visibleSections : activeSection ? [activeSection] : [];

  // Omnibar: controlled by the panel search state (typing filters the form
  // live); selecting a field/section jumps to it and highlights the field.
  const jumpToField = (sectionId: string, fieldKey: string) => {
    setSearch('');
    setSectionId(sectionId);
    setTab('form');
    requestAnimationFrame(() => {
      const element = document.querySelector(`[data-setting-key="${fieldKey}"]`);
      element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      element?.classList.add('rounded-md', 'ring-2', 'ring-ring/60');
      setTimeout(() => element?.classList.remove('ring-2', 'ring-ring/60'), 1600);
    });
  };
  // Deep-link from the command palette: jump to the exact field, whether
  // this panel was already open (event) or mounts after the request.
  // biome-ignore lint/correctness/useExhaustiveDependencies: jumpToField only sets state + queries the DOM
  useEffect(() => {
    const pending = consumePendingSettingsField();
    if (pending) jumpToField(pending.sectionId, pending.fieldKey);
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<SettingsFieldRequest>).detail;
      if (detail) jumpToField(detail.sectionId, detail.fieldKey);
    };
    window.addEventListener(SETTINGS_FIELD_EVENT, onRequest);
    return () => window.removeEventListener(SETTINGS_FIELD_EVENT, onRequest);
  }, []);

  useOmnibarContribution('settings', {
    placeholder: t('omnibar.settingsPlaceholder', { defaultValue: 'Search settings…' }),
    modeLabel: t('settings'),
    icon: Settings,
    value: search,
    emptySuggestionsLabel: t('omnibar.noSuggestions', { defaultValue: 'No settings match' }),
    onChange: (value) => {
      setSearch(value);
      if (value) setTab('form');
    },
    suggestions: (query) => {
      const needle = query.trim().toLowerCase();
      const matches = (text: string) => !needle || text.toLowerCase().includes(needle);
      const views = [
        { id: 'theme', label: 'Theme variables' },
        { id: 'pinned', label: 'Pinned panels' },
        { id: 'keybindings', label: 'Keybindings' },
        { id: 'context-menu', label: 'Context menu' },
        { id: 'json', label: 'JSON values' },
      ]
        .filter((view) => matches(view.label))
        .map((view) => ({
          id: `settings-view:${view.id}`,
          label: view.label,
          group: 'Views',
          onSelect: () => {
            setSearch('');
            setTab(view.id);
          },
        }));
      const sections = SETTINGS_SCHEMA.sections
        .filter((section) => matches(section.title))
        .map((section) => ({
          id: `settings-section:${section.id}`,
          label: section.title,
          description: section.description,
          group: 'Sections',
          onSelect: () => {
            setSearch('');
            setSectionId(section.id);
            setTab('form');
          },
        }));
      const fields = SETTINGS_SCHEMA.sections.flatMap((section) =>
        section.fields
          .filter(
            (field) =>
              matches(field.label) || matches(field.key) || matches(field.description ?? ''),
          )
          .map((field) => ({
            id: `setting:${field.key}`,
            label: field.label,
            description: `${section.title} · ${field.key}`,
            group: 'Settings',
            onSelect: () => jumpToField(section.id, field.key),
          })),
      );
      return [...fields.slice(0, 10), ...sections, ...views].slice(0, 14);
    },
    onSubmit: (value) => {
      const needle = value.trim().toLowerCase();
      if (!needle) return;
      for (const section of SETTINGS_SCHEMA.sections) {
        const field = section.fields.find(
          (entry) =>
            entry.label.toLowerCase().includes(needle) || entry.key.toLowerCase().includes(needle),
        );
        if (field) {
          jumpToField(section.id, field.key);
          return;
        }
      }
    },
  });

  useToolbarContributions('settings', {
    menus: {
      view: [
        {
          id: 'settings.sections',
          label: 'Settings section',
          submenu: SETTINGS_SCHEMA.sections.map((section) => ({
            id: `settings.section.${section.id}`,
            label: section.title,
            checked: !query && section.id === activeSection?.id,
            onSelect: () => {
              setSearch('');
              setSectionId(section.id);
              setTab('form');
            },
          })),
        },
        {
          id: 'settings.view-mode',
          label: 'Settings view',
          submenu: [
            {
              id: 'settings.view.form',
              label: 'Form',
              checked: tab === 'form',
              onSelect: () => setTab('form'),
            },
            {
              id: 'settings.view.json',
              label: 'JSON values',
              checked: tab === 'json',
              onSelect: () => setTab('json'),
            },
            {
              id: 'settings.view.pinned',
              label: 'Pinned panels',
              checked: tab === 'pinned',
              onSelect: () => setTab('pinned'),
            },
            {
              id: 'settings.view.theme',
              label: 'Theme variables',
              checked: tab === 'theme',
              onSelect: () => setTab('theme'),
            },
            {
              id: 'settings.view.keybindings',
              label: 'Keybindings',
              checked: tab === 'keybindings',
              onSelect: () => setTab('keybindings'),
            },
            {
              id: 'settings.view.context-menu',
              label: 'Context menu',
              checked: tab === 'context-menu',
              onSelect: () => setTab('context-menu'),
            },
          ],
        },
      ],
      panel: {
        label: 'Settings',
        items: [
          {
            id: 'settings.save',
            label: 'Save settings',
            icon: Save,
            disabled: !dirty || Object.keys(errors).length > 0 || saveMutation.isPending,
            onSelect: () => void persist(values, true),
          },
          {
            id: 'settings.search',
            label: 'Search settings…',
            icon: Search,
            onSelect: () => setSearchOpen(true),
          },
          {
            id: 'settings.reset-section',
            label: 'Reset section',
            icon: RotateCcw,
            separatorBefore: true,
            disabled: !activeSection,
            onSelect: () => activeSection && resetSection(activeSection.fields),
          },
          {
            id: 'settings.reset-all',
            label: 'Reset all settings',
            icon: RotateCcw,
            onSelect: resetAll,
          },
        ],
      },
    },
    context: [
      {
        id: 'settings.save',
        label: 'Save settings',
        icon: Save,
        disabled: !dirty || Object.keys(errors).length > 0 || saveMutation.isPending,
        onSelect: () => void persist(values, true),
      },
      {
        id: 'settings.reset-all',
        label: 'Reset all settings',
        icon: RotateCcw,
        onSelect: resetAll,
      },
    ],
    actions: [
      {
        id: 'settings.save',
        label: dirty ? 'Save settings (unsaved changes)' : 'Save settings',
        icon: Save,
        disabled: !dirty || Object.keys(errors).length > 0 || saveMutation.isPending,
        onSelect: () => void persist(values, true),
      },
      {
        id: 'settings.search',
        label: 'Search settings',
        icon: Search,
        onSelect: () => setSearchOpen(true),
      },
    ],
    status: [
      {
        id: 'settings.state',
        label: dirty ? 'Unsaved changes' : autosave ? 'Autosave on' : 'Saved',
      },
    ],
  });

  const navItems: {
    id: string;
    label: string;
    group: string;
    modifiedCount?: number;
    active: boolean;
    onSelect: () => void;
    prefetch?: () => void;
  }[] = [
    ...SETTINGS_SCHEMA.sections.map((section) => ({
      id: `section-${section.id}`,
      label: section.title,
      group: 'Settings',
      modifiedCount: section.fields.filter((field) => isModified(field.key)).length,
      active: tab === 'form' && !query && activeSection?.id === section.id,
      onSelect: () => {
        setSearch('');
        setSectionId(section.id);
        setTab('form');
      },
    })),
    {
      id: 'view-profiles',
      group: 'Customise',
      label: 'Profiles & themes',
      active: tab === 'profiles',
      onSelect: () => setTab('profiles'),
      prefetch: prefetchProfileEditor,
    },
    {
      id: 'view-theme',
      group: 'Customise',
      label: 'Theme',
      active: tab === 'theme',
      onSelect: () => setTab('theme'),
      prefetch: prefetchThemeEditor,
    },
    {
      id: 'view-pinned',
      group: 'Customise',
      label: 'Pinned panels',
      active: tab === 'pinned',
      onSelect: () => setTab('pinned'),
    },
    {
      id: 'view-keybindings',
      group: 'Customise',
      label: 'Keybindings',
      active: tab === 'keybindings',
      onSelect: () => setTab('keybindings'),
    },
    {
      id: 'view-context-menu',
      group: 'Customise',
      label: 'Context menu',
      active: tab === 'context-menu',
      onSelect: () => setTab('context-menu'),
      prefetch: prefetchContextMenuEditor,
    },
    ...(adminStatus.data?.isOwner
      ? [
          {
            id: 'view-host-access',
            group: 'Advanced',
            label: 'Host access',
            active: tab === 'host-access',
            onSelect: () => setTab('host-access'),
          },
        ]
      : []),
    {
      id: 'view-language-servers',
      group: 'Advanced',
      label: 'Language servers',
      active: tab === 'language-servers',
      onSelect: () => setTab('language-servers'),
      prefetch: prefetchLanguageServers,
    },
    {
      id: 'view-shell-layout',
      group: 'Advanced',
      label: 'Edit shell layout',
      active: false,
      onSelect: () => useAppStore.getState().setShellEditMode(true),
    },
    {
      id: 'view-json',
      group: 'Advanced',
      label: 'JSON values',
      active: tab === 'json',
      onSelect: () => setTab('json'),
      prefetch: prefetchJsonView,
    },
  ];

  return (
    <div className="flex h-full min-h-0">
      <nav
        aria-label="Settings sections"
        className="flex w-44 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-2"
      >
        {navItems.map((item, index) => (
          <div key={item.id} className="contents">
            {item.group !== navItems[index - 1]?.group ? (
              <p
                className={cn(
                  'px-2 pb-1 text-[11px] font-medium tracking-wide text-muted-foreground uppercase',
                  index > 0 && 'pt-3',
                )}
              >
                {item.group}
              </p>
            ) : null}
            <button
              type="button"
              aria-current={item.active || undefined}
              className={cn(
                'flex items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground',
                item.active
                  ? 'bg-accent font-medium text-accent-foreground'
                  : 'text-muted-foreground',
              )}
              onClick={item.onSelect}
              onMouseEnter={item.prefetch}
              onFocus={item.prefetch}
            >
              <span className="min-w-0 flex-1 truncate">{item.label}</span>
              {item.modifiedCount ? (
                <span
                  role="img"
                  className="shrink-0 rounded-full bg-primary/15 px-1.5 text-[11px] font-medium text-primary"
                  aria-label={`${item.modifiedCount} modified`}
                >
                  {item.modifiedCount}
                </span>
              ) : null}
            </button>
          </div>
        ))}
      </nav>
      {/* min-h-0: without it this column's min-content height can exceed
          the panel, pushing the ScrollArea viewport past the bottom
          edge so the last row stays clipped even at max scroll. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!session ? (
          <Alert className="m-3 mb-0">
            <AlertTitle>{t('settings.signedOut', { defaultValue: 'Signed out' })}</AlertTitle>
            <AlertDescription>
              {t('settings.signedOutDescription', {
                defaultValue:
                  'Settings are stored in this browser only. Sign in to sync them to your account.',
              })}
            </AlertDescription>
            <Button
              size="sm"
              variant="outline"
              className="mt-2"
              onClick={() => useAppStore.getState().setAuthDialogOpen(true)}
            >
              {t('signIn', { defaultValue: 'Sign in' })}
            </Button>
          </Alert>
        ) : null}
        <p className="border-b border-border px-6 py-2 text-xs text-muted-foreground">
          {activeProfileLabel
            ? t('settingsProfileScope', {
                profile: activeProfileLabel,
                defaultValue:
                  'Settings for the {{profile}} profile — each profile keeps its own settings.',
              })
            : t('settingsNoProfileScope', {
                defaultValue:
                  'Settings for the custom stack (no profile) — each profile keeps its own settings.',
              })}
        </p>

        {tab === 'profiles' ? (
          <ScrollArea className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading profiles…" />}>
              <ProfileStackEditor />
            </Suspense>
          </ScrollArea>
        ) : tab === 'theme' ? (
          <ScrollArea className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading theme editor…" />}>
              <ThemeEditor />
            </Suspense>
          </ScrollArea>
        ) : tab === 'pinned' ? (
          <ScrollArea className="min-h-0 flex-1">
            <PinnedPanelsEditor />
          </ScrollArea>
        ) : tab === 'keybindings' ? (
          <ScrollArea className="min-h-0 flex-1">
            <KeybindingsEditor />
          </ScrollArea>
        ) : tab === 'context-menu' ? (
          <ScrollArea className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading context menu editor…" />}>
              <ContextMenuEditor />
            </Suspense>
          </ScrollArea>
        ) : tab === 'host-access' && adminStatus.data?.isOwner ? (
          <ScrollArea className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading host access…" />}>
              <HostAccessAdmin />
            </Suspense>
          </ScrollArea>
        ) : tab === 'language-servers' ? (
          <ScrollArea className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading language servers…" />}>
              <LanguageServersSettings />
            </Suspense>
          </ScrollArea>
        ) : tab === 'json' ? (
          <div className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading JSON view…" />}>
              <JsonValuesView values={values} />
            </Suspense>
          </div>
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            {/* w-full + min-w-0 + box-border: the column never exceeds
                the scroll viewport, so the right padding (matching
                the left) always stays inside it instead of the switch
                column being pushed past the right edge. max-w-5xl +
                two-column field grid on wide panels so the content
                fills the panel instead of leaving a right void;
                pb-10 keeps the last row fully clear of the bottom
                edge at max scroll. */}
            <div className="mx-auto box-border w-full min-w-0 max-w-5xl space-y-8 px-6 pt-5 pb-10">
              {sectionsToRender.length === 0 ? (
                <div className="flex flex-col items-start gap-2 py-10">
                  <p className="text-sm font-medium">
                    {t('settings.noMatches', {
                      search,
                      defaultValue: 'No settings match “{{search}}”.',
                    })}
                  </p>
                  <p className="text-sm text-muted-foreground">
                    {t('settings.noMatchesHint', {
                      defaultValue: 'Try a different term, or clear the search.',
                    })}
                  </p>
                  <Button size="sm" variant="outline" onClick={() => setSearch('')}>
                    {t('settings.clearSearch', { defaultValue: 'Clear search' })}
                  </Button>
                </div>
              ) : null}
              {sectionsToRender.map((section) => (
                /* min-w-0: a <fieldset> defaults to min-inline-size:
                   min-content, so one long unbreakable field key made
                   the whole section wider than the padded column and
                   clipped the switches at the right edge. */
                <FieldSet key={section.id} className="min-w-0">
                  <div>
                    <FieldLegend>{section.title}</FieldLegend>
                    {section.description ? (
                      <p className="text-sm text-muted-foreground">{section.description}</p>
                    ) : null}
                  </div>
                  {/* Two columns once the viewport is wide enough for
                      ~26rem columns; minmax(0,1fr) so a long label or
                      control can never widen a column past the panel. */}
                  <FieldGroup className="grid min-w-0 grid-cols-[minmax(0,1fr)] content-start gap-x-10 gap-y-5 xl:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
                    {section.fields.map((field) => (
                      <SettingFieldControl
                        key={field.key}
                        field={field}
                        value={values[field.key]}
                        error={errors[field.key]}
                        modified={isModified(field.key)}
                        onChange={updateValue}
                        onReset={resetField}
                      />
                    ))}
                  </FieldGroup>
                  <Separator />
                </FieldSet>
              ))}
            </div>
          </ScrollArea>
        )}
      </div>
      <Dialog open={searchOpen} onOpenChange={setSearchOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Search settings</DialogTitle>
          </DialogHeader>
          <Input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search settings…"
            autoFocus
            onKeyDown={(event) => {
              if (event.key === 'Enter') {
                setTab('form');
                setSearchOpen(false);
              }
            }}
          />
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setSearch('');
                setSearchOpen(false);
              }}
            >
              Clear
            </Button>
            <Button
              onClick={() => {
                setTab('form');
                setSearchOpen(false);
              }}
            >
              Show matches
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={pendingDanger !== null}
        onOpenChange={(open) => {
          if (!open) setPendingDanger(null);
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {pendingDanger
                ? pendingDanger.value === true
                  ? t('settings.dangerTurnOn', {
                      label: pendingDanger.field.label,
                      defaultValue: 'Turn on “{{label}}”?',
                    })
                  : pendingDanger.value === false
                    ? t('settings.dangerTurnOff', {
                        label: pendingDanger.field.label,
                        defaultValue: 'Turn off “{{label}}”?',
                      })
                    : t('settings.dangerSetNever', {
                        label: pendingDanger.field.label,
                        defaultValue: 'Set “{{label}}” to never?',
                      })
                : ''}
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">{pendingDanger?.consequence}</p>
          <p className="text-sm text-muted-foreground">
            {t('settings.dangerReversible', {
              defaultValue: 'You can change this back at any time.',
            })}
          </p>
          <DialogFooter>
            <Button variant="ghost" autoFocus onClick={() => setPendingDanger(null)}>
              {t('settings.dangerCancel', { defaultValue: 'Cancel' })}
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                if (pendingDanger) applyValue(pendingDanger.field.key, pendingDanger.value);
                setPendingDanger(null);
              }}
            >
              {pendingDanger?.value === false
                ? t('settings.dangerConfirmOff', { defaultValue: 'Turn it off' })
                : pendingDanger?.value === true
                  ? t('settings.dangerConfirmOn', { defaultValue: 'Turn it on' })
                  : t('settings.dangerConfirmNever', { defaultValue: 'Set to never' })}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}

const PinnedPanelsEditor = memo(function PinnedPanelsEditor() {
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
  const pinnedPlacement = useSetting<string>('general.pinnedPlacement');
  const setPinned = (next: string[]) => updateSettingsValues({ 'general.pinnedPanels': next });
  const move = (id: string, delta: number) => {
    const index = pinnedPanels.indexOf(id);
    const target = index + delta;
    if (index < 0 || target < 0 || target >= pinnedPanels.length) return;
    const next = [...pinnedPanels];
    [next[index], next[target]] = [next[target], next[index]];
    setPinned(next);
  };
  return (
    <div className="mx-auto w-full max-w-4xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h3 className="text-sm font-medium">Pinned panels</h3>
        <p className="text-sm text-muted-foreground">
          Pinned apps appear in this order on the chosen surface — sidebar, activity bar (bottom
          placement is the taskbar) or floating dock. Drag them there to reorder, or use the arrows.
          Unpinned panels still open from the command palette and menus.
        </p>
      </div>
      <div className="flex items-center gap-2">
        <Label className="text-sm">Placement</Label>
        <Select
          value={pinnedPlacement ?? 'sidebar'}
          onValueChange={(value) => updateSettingsValues({ 'general.pinnedPlacement': value })}
        >
          <SelectTrigger className="h-8 w-56">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {PINNED_PLACEMENTS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="grid gap-1">
        {PANEL_IDS.map((id) => {
          const Icon = PANEL_ICONS[id];
          const pinned = pinnedPanels.includes(id);
          const index = pinnedPanels.indexOf(id);
          return (
            <div
              key={id}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
            >
              <Icon size={16} animateOnHover />
              <span className="min-w-0 flex-1 truncate text-sm">{panelTitle(id)}</span>
              {pinned ? (
                <>
                  <Tip content="Move up">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={index === 0}
                      onClick={() => move(id, -1)}
                    >
                      <ArrowUp className="size-3.5" />
                    </Button>
                  </Tip>
                  <Tip content="Move down">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      disabled={index === pinnedPanels.length - 1}
                      onClick={() => move(id, 1)}
                    >
                      <ArrowDown className="size-3.5" />
                    </Button>
                  </Tip>
                </>
              ) : null}
              <Button
                variant={pinned ? 'secondary' : 'ghost'}
                size="sm"
                onClick={() =>
                  setPinned(
                    pinned ? pinnedPanels.filter((entry) => entry !== id) : [...pinnedPanels, id],
                  )
                }
              >
                {pinned ? <PinOff /> : <Pin />}
                {pinned ? 'Unpin' : 'Pin'}
              </Button>
            </div>
          );
        })}
      </div>
    </div>
  );
});

const KeybindingsEditor = memo(function KeybindingsEditor() {
  useKeybindingsVersion();
  const [capturing, setCapturing] = useState<string | null>(null);
  const [pendingConflict, setPendingConflict] = useState<{
    commandId: string;
    commandLabel: string;
    binding: string;
    previousBinding: string;
    conflicts: { id: string; label: string }[];
  } | null>(null);
  const grouped = useMemo(() => {
    const byCategory = new Map<string, ReturnType<typeof listCommands>>();
    for (const command of listCommands()) {
      const list = byCategory.get(command.category) ?? [];
      list.push(command);
      byCategory.set(command.category, list);
    }
    return [...byCategory.entries()];
  }, []);

  useEffect(() => {
    if (!capturing) return;
    setKeybindingCapture(true);
    const onKeyDown = (event: KeyboardEvent) => {
      event.preventDefault();
      event.stopPropagation();
      if (event.key === 'Escape') {
        setCapturing(null);
        return;
      }
      const binding = bindingFromEvent(event);
      if (!binding) return;
      const conflicts = conflictsFor(binding, capturing);
      if (conflicts.length > 0) {
        setPendingConflict({
          commandId: capturing,
          commandLabel:
            listCommands().find((command) => command.id === capturing)?.label ?? capturing,
          binding,
          previousBinding: bindingFor(capturing),
          conflicts: conflicts.map((command) => ({ id: command.id, label: command.label })),
        });
        setCapturing(null);
        return;
      }
      updateSettingsValues({
        'keybindings.overrides': { ...getBindingOverrides(), [capturing]: binding },
      });
      setCapturing(null);
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      setKeybindingCapture(false);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [capturing]);

  const resetBinding = (commandId: string) => {
    const next = { ...getBindingOverrides() };
    delete next[commandId];
    updateSettingsValues({ 'keybindings.overrides': next });
  };
  const resolveConflict = (resolution: BindingConflictResolution) => {
    if (!pendingConflict) return;
    updateSettingsValues({
      'keybindings.overrides': resolveBindingConflict(
        getBindingOverrides(),
        pendingConflict.commandId,
        pendingConflict.binding,
        pendingConflict.conflicts.map((conflict) => conflict.id),
        resolution,
        pendingConflict.previousBinding,
      ),
    });
    setPendingConflict(null);
  };
  const duplicates = findDuplicateBindings(
    listCommands().map((command) => ({ id: command.id, binding: bindingFor(command.id) })),
  );
  const labelFor = (commandId: string) =>
    listCommands().find((command) => command.id === commandId)?.label ?? commandId;
  const unbind = (commandId: string) => {
    updateSettingsValues({
      'keybindings.overrides': { ...getBindingOverrides(), [commandId]: '' },
    });
  };

  return (
    <div className="mx-auto w-full max-w-4xl space-y-6 px-6 pt-5 pb-10">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">Keybindings</h3>
          <p className="text-sm text-muted-foreground">
            Click a binding, then press the new key combination. Esc cancels.
          </p>
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => updateSettingsValues({ 'keybindings.overrides': {} })}
        >
          <RotateCcw /> Reset all
        </Button>
      </div>
      {pendingConflict ? (
        <Alert role="alertdialog" aria-label="Shortcut conflict">
          <AlertTitle>
            {formatBinding(pendingConflict.binding)} is already bound to{' '}
            {pendingConflict.conflicts.map((conflict) => conflict.label).join(', ')}
          </AlertTitle>
          <AlertDescription>
            Choose what happens to {pendingConflict.commandLabel} and the conflicting{' '}
            {pendingConflict.conflicts.length === 1 ? 'command' : 'commands'}.
          </AlertDescription>
          <div className="mt-2 flex flex-wrap gap-2">
            <Button size="sm" onClick={() => resolveConflict('replace')}>
              Replace (unbind {pendingConflict.conflicts.map((c) => c.label).join(', ')})
            </Button>
            {pendingConflict.conflicts.length === 1 && pendingConflict.previousBinding ? (
              <Button size="sm" variant="outline" onClick={() => resolveConflict('swap')}>
                Swap with {pendingConflict.conflicts[0].label}
              </Button>
            ) : null}
            <Button
              size="sm"
              variant="outline"
              onClick={() => {
                setCapturing(pendingConflict.commandId);
                setPendingConflict(null);
              }}
            >
              Press different keys
            </Button>
            <Button size="sm" variant="ghost" onClick={() => setPendingConflict(null)}>
              Cancel
            </Button>
          </div>
        </Alert>
      ) : null}
      {grouped.map(([category, commands]) => (
        <div key={category} className="space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {category}
          </p>
          {commands.map((command) => {
            const binding = bindingFor(command.id);
            return (
              <div
                key={command.id}
                className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
              >
                <span className="min-w-0 flex-1 truncate text-sm">
                  {command.label}
                  {binding && duplicates.has(binding) ? (
                    <span className="ml-2 text-xs text-destructive">
                      Also bound to{' '}
                      {duplicates
                        .get(binding)
                        ?.filter((id) => id !== command.id)
                        .map(labelFor)
                        .join(', ')}
                    </span>
                  ) : null}
                </span>
                <Button
                  variant={capturing === command.id ? 'default' : 'outline'}
                  size="sm"
                  className="min-w-24 font-mono"
                  onClick={() => {
                    setPendingConflict(null);
                    setCapturing(command.id);
                  }}
                >
                  {capturing === command.id
                    ? 'Press keys…'
                    : binding
                      ? formatBinding(binding)
                      : 'Unbound'}
                </Button>
                {binding ? (
                  <Tip content="Unbind">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => unbind(command.id)}
                    >
                      <X className="size-3.5" />
                    </Button>
                  </Tip>
                ) : null}
                {isOverridden(command.id) ? (
                  <Tip content="Reset to default">
                    <Button
                      variant="ghost"
                      size="icon"
                      className="size-7"
                      onClick={() => resetBinding(command.id)}
                    >
                      <RotateCcw className="size-3.5" />
                    </Button>
                  </Tip>
                ) : null}
              </div>
            );
          })}
        </div>
      ))}
    </div>
  );
});

const SettingFieldControl = memo(function SettingFieldControl({
  field,
  value,
  error,
  modified,
  onChange,
  onReset,
}: {
  field: SettingField;
  value: unknown;
  error?: string;
  modified: boolean;
  onChange: (key: string, value: unknown) => void;
  onReset: (key: string) => void;
}) {
  const id = `setting-${field.key}`;
  const horizontal = field.type === 'boolean';

  return (
    <Field
      orientation={horizontal ? 'horizontal' : 'vertical'}
      data-invalid={Boolean(error)}
      data-setting-key={field.key}
      className="min-w-0"
    >
      {/* min-w-0 on the label column: FieldContent is flex-1 without
          it, so its min-content (long label/description) forced the
          row wider than the column and pushed the switch past the
          right padding. The raw key is not rendered under the
          description; it lives in the label tooltip (and the JSON
          view), while search still matches on it. */}
      <FieldContent className="min-w-0">
        <div className="flex items-center gap-1.5">
          <Tip content={<span className="font-mono text-[11px]">{field.key}</span>}>
            <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
          </Tip>
          {modified ? (
            <>
              <span
                role="img"
                className="size-1.5 shrink-0 rounded-full bg-primary"
                aria-label="Modified from default"
              />
              <Tip content="Reset to default">
                <Button
                  type="button"
                  variant="ghost"
                  size="icon"
                  className="size-5 shrink-0 text-muted-foreground"
                  aria-label={`Reset ${field.label} to default`}
                  onClick={() => onReset(field.key)}
                >
                  <RotateCcw className="size-3" />
                </Button>
              </Tip>
            </>
          ) : null}
        </div>
        {field.description ? <FieldDescription>{field.description}</FieldDescription> : null}
      </FieldContent>
      {/* Switch column never shrinks or overflows: fixed 32px switch
          stays fully inside the column's right padding. */}
      <div className={cn(horizontal ? 'ml-auto shrink-0' : 'w-full min-w-0')}>
        {renderControl(field, id, value, (next) => onChange(field.key, next))}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
});

function renderControl(
  field: SettingField,
  id: string,
  value: unknown,
  onChange: (value: unknown) => void,
) {
  switch (field.type) {
    case 'boolean':
      return (
        <Switch id={id} checked={value === true} onCheckedChange={(checked) => onChange(checked)} />
      );
    case 'select':
      return (
        <Select
          value={typeof value === 'string' ? value : ''}
          onValueChange={(next) => {
            if (next) onChange(next);
          }}
        >
          <SelectTrigger id={id} className="w-full">
            <SelectValue placeholder={field.placeholder ?? 'Select…'} />
          </SelectTrigger>
          <SelectContent>
            {(field.options ?? []).map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      );
    case 'multiselect': {
      const selected = Array.isArray(value) ? value.map(String) : [];
      return (
        <div className="space-y-2">
          {(field.options ?? []).map((option) => (
            <div key={option.value} className="flex items-center gap-2">
              <Checkbox
                id={`${id}-${option.value}`}
                checked={selected.includes(option.value)}
                onCheckedChange={(checked) =>
                  onChange(
                    checked
                      ? [...selected, option.value]
                      : selected.filter((entry) => entry !== option.value),
                  )
                }
              />
              <Label htmlFor={`${id}-${option.value}`}>{option.label}</Label>
            </div>
          ))}
        </div>
      );
    }
    case 'slider': {
      const numeric = typeof value === 'number' ? value : Number(field.default ?? field.min ?? 0);
      return (
        <div className="flex items-center gap-3">
          <Slider
            id={id}
            className="flex-1"
            value={[numeric]}
            min={field.min ?? 0}
            max={field.max ?? 100}
            step={field.step ?? 1}
            onValueChange={(next) => {
              const first = Array.isArray(next) ? next[0] : next;
              if (typeof first === 'number') onChange(first);
            }}
          />
          <span className="w-10 text-right font-mono text-sm">{numeric}</span>
        </div>
      );
    }
    case 'number':
      return (
        <Input
          id={id}
          type="number"
          value={typeof value === 'number' ? value : ''}
          min={field.min}
          max={field.max}
          step={field.step}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value === '' ? 0 : Number(event.target.value))}
        />
      );
    case 'color':
      return (
        <Suspense fallback={<div className="h-8 w-full rounded-md border border-border" />}>
          <ColorPicker
            id={id}
            value={typeof value === 'string' ? value : '#000000'}
            label={field.label}
            className="w-full"
            inputClassName="flex-1"
            onChange={onChange}
          />
        </Suspense>
      );
    case 'textarea':
      return (
        <Textarea
          id={id}
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'date':
      return (
        <Input
          id={id}
          type="date"
          value={typeof value === 'string' ? value : ''}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    case 'password':
      return (
        <Input
          id={id}
          type="password"
          autoComplete="off"
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
    default:
      return (
        <Input
          id={id}
          type="text"
          value={typeof value === 'string' ? value : ''}
          placeholder={field.placeholder}
          onChange={(event) => onChange(event.target.value)}
        />
      );
  }
}
