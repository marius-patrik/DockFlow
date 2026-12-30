/** Extracted from ../SettingsPanel.tsx (ratchet split): settings navigation, values and contributions hook. Behavior preserved verbatim. */

import { currentAccountEpoch, isCurrentAccount } from '@dockflow/lib/account-epoch';
import { RotateCcw, Search, Settings } from '@dockflow/lib/components/AnimatedIcon';
import { toast } from '@dockflow/lib/components/ui/toast';
import { dangerousSettingChange } from '@dockflow/lib/dangerous-setting/dangerous-setting-change';
import { APP_VERSION } from '@dockflow/lib/help/app-version';
import { useOmnibarContribution } from '@dockflow/lib/omnibar';
import { consumePendingSettingsField } from '@dockflow/lib/palette/consume-pending-settings-field';
import { consumePendingSettingsTab } from '@dockflow/lib/palette/consume-pending-settings-tab';
import {
  SETTINGS_FIELD_EVENT,
  type SettingsFieldRequest,
} from '@/lib/palette/settings-field-request';
import { SETTINGS_TAB_EVENT } from '@/lib/palette/settings-tab-request';
import { SYNCED_SETTING_KEYS } from '@/lib/profile-sync/synced-setting-keys';
} from '@dockflow/lib/palette/settings-field-request';
import { SETTINGS_TAB_EVENT } from '@dockflow/lib/palette/settings-tab-request';
import {
  applySettings,
  defaultValues,
  getSettingsValues,
  loadLocalSettings,
  mergeWithDefaults,
  type SettingField,
  type SettingsValues,
  saveLocalSettings,
  useSetting,
} from '@dockflow/lib/settings';
import { recordSettingsHistory } from '@dockflow/lib/settings-history/settings-history-store';
import { resolveSettingsNavGrouping } from '@dockflow/lib/settings-intent-group';
import {
  noteSettingsServerUpdatedAt,
  noteSettingsServerVersion,
  settingsSaveQueue,
  settingsServerUpdatedAt,
  settingsServerVersion,
} from '@/lib/settings-save-queue';
import { ALL_FIELDS, SETTINGS_SCHEMA } from '@/lib/settings-schema';
import { matchesSectionQuery } from '@/lib/settings-search/matches-section-query';
import { matchesSettingQuery } from '@/lib/settings-search/matches-setting-query';
import { resolveSettingsFieldSection } from '@/lib/settings-search/resolve-settings-field-section';
import { scoreSettingMatch } from '@/lib/settings-search/score-setting-match';
} from '@dockflow/lib/settings-save-queue';
import { ALL_FIELDS, SETTINGS_SCHEMA } from '@dockflow/lib/settings-schema';
import { matchesSectionQuery } from '@dockflow/lib/settings-search/matches-section-query';
import { matchesSettingQuery } from '@dockflow/lib/settings-search/matches-setting-query';
import { resolveSettingsFieldSection } from '@dockflow/lib/settings-search/resolve-settings-field-section';
import { scoreSettingMatch } from '@dockflow/lib/settings-search/score-setting-match';
import {
  firstSectionIdForSurface,
  initialSettingsTab,
  type SettingsSurface,
  sectionBelongsToSurface,
  surfaceTitle,
  viewBelongsToSurface,
} from '@dockflow/lib/settings-surface';
import { validateSettings } from '@dockflow/lib/settings-validation';
import {
  isShellRegionHidden,
  SHELL_REGION_VISIBILITY_KEYS,
  SHELL_REGIONS,
} from '@dockflow/lib/shell-layout';
import { saveSettingsWithConflictChoice } from '@dockflow/lib/sync-conflict/save-settings-with-conflict-choice';
import { findProfile, parseProfileState } from '@dockflow/lib/theme-stack';
import { useToolbarContributions } from '@dockflow/lib/toolbar';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Save } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreferencesHost } from './preferences-host/get-preferences-host';
import type { PendingDangerousSetting } from './SettingsDialogs';

export {
  ContextMenuEditor,
  LanguageServersSettings,
  PluginsSettings,
  ProfileStackEditor,
  ThemeEditor,
} from './lazy-editors';

import { settingsNavItems } from './settings-nav-items';

export function useSettingsPanel(surface: SettingsSurface = 'preferences') {
  const title = surfaceTitle(surface);
  const { t } = useTranslation();
  const host = getPreferencesHost();
  const trpc = host.usePreferencesApi();
  const client = host.usePreferencesClient();
  const { data: session } = host.useSession();
  const adminStatus = useQuery({
    ...trpc.admin.status.queryOptions(),
    enabled: Boolean(session),
  });
  const [initial] = useState(loadLocalSettings);
  const [values, setValues] = useState<SettingsValues>(initial.values);
  const [savedValues, setSavedValues] = useState<SettingsValues>(initial.values);
  // Last persisted snapshot: history diffs against this, not the live
  // values (applyValue already applied the edit live, so diffing live
  // would record nothing — verified headlessly, UX §15).
  const savedValuesRef = useRef<SettingsValues>(initial.values);
  useEffect(() => {
    savedValuesRef.current = savedValues;
  }, [savedValues]);
  const [localUpdatedAt, setLocalUpdatedAt] = useState<string | null>(initial.updatedAt);
  const [sectionId, setSectionId] = useState(
    firstSectionIdForSurface(SETTINGS_SCHEMA.sections, surface),
  );
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState(() => initialSettingsTab(surface, consumePendingSettingsTab()));
  // Tab deep-links (general.keybindings / general.select-theme, setup
  // checklist pick-a-look); a tab only lands on its owning surface.
  useEffect(() => {
    const onTab = (event: Event) => {
      const detail = (event as CustomEvent<string>).detail;
      if (detail && viewBelongsToSurface(detail, surface)) setTab(detail);
    };
    window.addEventListener(SETTINGS_TAB_EVENT, onTab);
    return () => window.removeEventListener(SETTINGS_TAB_EVENT, onTab);
  }, [surface]);
  const [searchOpen, setSearchOpen] = useState(false);
  // A change entering a field's dangerous value, held until the user
  // confirms the consequence (.agents/notes/plans/ux-phase9.md).
  const [pendingDanger, setPendingDanger] = useState<PendingDangerousSetting | null>(null);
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

  const persist = useCallback(
    async (rawNext: SettingsValues, notify: boolean) => {
      const extras = getSettingsValues();
      const liveExtras = {
        'general.pinnedPanels': extras['general.pinnedPanels'],
        'keybindings.overrides': extras['keybindings.overrides'],
        'keybindings.whenClauses': extras['keybindings.whenClauses'],
        'general.hiddenStatusItems': extras['general.hiddenStatusItems'],
        'editor.languageOverrides': extras['editor.languageOverrides'],
        'appearance.themeVars': extras['appearance.themeVars'],
        'appearance.profileState': extras['appearance.profileState'],
        'appearance.panelIconMappings': extras['appearance.panelIconMappings'],
        'appearance.fileIconMappings': extras['appearance.fileIconMappings'],
        'appearance.customIcons': extras['appearance.customIcons'],
        'general.contextMenu': extras['general.contextMenu'],
        'general.shellLayout': extras['general.shellLayout'] ?? null,
        // Per-account synced panel state rides the live record, so a
        // Preferences save never rolls back a panel's newer setups.
        ...Object.fromEntries(SYNCED_SETTING_KEYS.map((key) => [key, extras[key]])),
      };
      const next = { ...rawNext, ...liveExtras };
      recordSettingsHistory({ ...savedValuesRef.current, ...liveExtras }, next, 'preferences');
      savedValuesRef.current = next;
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
          const result = await saveSettingsWithConflictChoice(
            (baseUpdatedAt, baseVersion) =>
              saveMutation.mutateAsync({ data: next, baseUpdatedAt, baseVersion }),
            () => client.settings.get.query(),
            next,
            settingsServerUpdatedAt() ?? undefined,
            settingsServerVersion(),
          );
          noteSettingsServerUpdatedAt(result.updatedAt);
          noteSettingsServerVersion(result.version);
          if (!isCurrentAccount(epoch)) return;
          saveLocalSettings(next, result.updatedAt, userId);
          setLocalUpdatedAt(result.updatedAt);
        });
        try {
          await settingsSaveQueue.flush();
          if (notify)
            toast.add({ title: `${title} saved`, description: 'Synced to your account.' });
        } catch (error) {
          toast.add({
            title: 'Saved locally only',
            description: error instanceof Error ? error.message : 'Server save failed',
          });
        }
      } else if (notify) {
        toast.add({ title: `${title} saved`, description: 'Stored in this browser.' });
      }
    },
    [session, saveMutation.mutateAsync, title, client],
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
  useEffect(() => {
    if (!session || !serverSettings.data) return;
    if (serverAppliedFor.current === session.user.id) return;
    serverAppliedFor.current = session.user.id;
    const { data, updatedAt, version } = serverSettings.data;
    noteSettingsServerUpdatedAt(updatedAt);
    noteSettingsServerVersion(version);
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
  }, [session, serverSettings.data, localUpdatedAt, persist, values]);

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
    // History records at the persist choke point below (diff-based,
    // secret-filtered), so applying a value never double-records.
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
  // every other change applies immediately (.agents/notes/plans/ux-phase9.md).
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
        .filter((section) => sectionBelongsToSurface(section.id, surface))
        .map((section) => ({
          ...section,
          // Synonym-aware, diacritics-insensitive, multi-token (phase 16):
          // "dark", "taskbar", "tmavý" find their setting.
          // Every field is filtered on every query: a section-name
          // match no longer dumps the whole section (the section
          // title/synonyms are in each field's haystack, so searching
          // a section still finds all of its fields — and only them).
          fields: query
            ? section.fields.filter((field) => matchesSettingQuery(field, section, query))
            : section.fields,
        }))
        .filter((section) => section.fields.length > 0),
    [query, surface],
  );
  const activeSection = query
    ? null
    : (visibleSections.find((section) => section.id === sectionId) ?? visibleSections[0]);
  const sectionsToRender = query ? visibleSections : activeSection ? [activeSection] : [];

  // Search result navigation: ordered keys of every filtered field,
  // Enter/Shift+Enter (or the prev/next buttons) move the highlight
  // between them and scroll the current one into view.
  const searchResultKeys = useMemo(
    () => (query ? visibleSections.flatMap((s) => s.fields.map((f) => f.key)) : []),
    [query, visibleSections],
  );
  const [activeResultIndex, setActiveResultIndex] = useState(0);
  const [resultQuery, setResultQuery] = useState(query);
  if (resultQuery !== query) {
    setResultQuery(query);
    setActiveResultIndex(0);
  }
  const activeResultKey =
    searchResultKeys[Math.min(activeResultIndex, Math.max(searchResultKeys.length - 1, 0))] ?? null;
  const moveSearchResult = useCallback(
    (delta: number) => {
      if (searchResultKeys.length === 0) return;
      const next =
        (Math.min(activeResultIndex, searchResultKeys.length - 1) +
          delta +
          searchResultKeys.length) %
        searchResultKeys.length;
      setActiveResultIndex(next);
      const key = searchResultKeys[next];
      requestAnimationFrame(() => {
        document
          .querySelector(`[data-setting-key="${key}"]`)
          ?.scrollIntoView({ block: 'center', behavior: 'smooth' });
      });
    },
    [activeResultIndex, searchResultKeys],
  );

  // Visibility switches reflect the live shell layout, not a stale
  // form value: a stored layout that hides the titlebar shows the
  // switch off even before the key was ever written.
  const shellLayout = host.useShellLayoutState().config;
  const displayValues = useMemo(() => {
    const next = { ...values };
    for (const { id } of SHELL_REGIONS) {
      next[SHELL_REGION_VISIBILITY_KEYS[id]] = !isShellRegionHidden(shellLayout, id);
    }
    return next;
  }, [values, shellLayout]);

  // Omnibar: controlled by the panel search state (typing filters the form
  // live); selecting a field/section jumps to it and highlights the field.
  const jumpToField = useCallback(
    (requestedSectionId: string | undefined, fieldKey: string) => {
      const sectionId =
        requestedSectionId ?? resolveSettingsFieldSection(SETTINGS_SCHEMA.sections, fieldKey);
      if (!sectionId || !sectionBelongsToSurface(sectionId, surface)) {
        // Key lives on the other surface (or is unknown): searching for it
        // shows the match/no-match state instead of a dead jump.
        setSearch(fieldKey);
        setTab('form');
        return;
      }
      setSearch('');
      setSectionId(sectionId);
      setTab('form');
      requestAnimationFrame(() => {
        const element = document.querySelector(`[data-setting-key="${fieldKey}"]`);
        element?.scrollIntoView({ block: 'center', behavior: 'smooth' });
        element?.classList.add('rounded-md', 'ring-2', 'ring-ring/60');
        setTimeout(() => element?.classList.remove('ring-2', 'ring-ring/60'), 1600);
      });
    },
    [surface],
  );
  // Deep-link from the command palette: jump to the exact field, whether
  // this panel was already open (event) or mounts after the request.
  useEffect(() => {
    const pending = consumePendingSettingsField();
    if (pending) jumpToField(pending.sectionId, pending.fieldKey);
    const onRequest = (event: Event) => {
      const detail = (event as CustomEvent<SettingsFieldRequest>).detail;
      if (detail) jumpToField(detail.sectionId, detail.fieldKey);
    };
    window.addEventListener(SETTINGS_FIELD_EVENT, onRequest);
    return () => window.removeEventListener(SETTINGS_FIELD_EVENT, onRequest);
  }, [jumpToField]);

  useOmnibarContribution(surface === 'appearance' ? 'appearance' : 'settings', {
    placeholder: `Search ${title.toLowerCase()}…`,
    modeLabel: title,
    icon: Settings,
    value: search,
    emptySuggestionsLabel: `No ${title.toLowerCase()} match`,
    onChange: (value) => {
      setSearch(value);
      if (value) setTab('form');
    },
    suggestions: (query) => {
      const needle = query.trim().toLowerCase();
      const matches = (text: string) => !needle || text.toLowerCase().includes(needle);
      const views = [
        { id: 'profiles', label: 'Profiles & themes' },
        { id: 'theme', label: 'Theme variables' },
        { id: 'pinned', label: 'Pinned panels' },
        { id: 'keybindings', label: 'Keybindings' },
        { id: 'window-rules', label: 'Window rules' },
        { id: 'context-menu', label: 'Context menu' },
        { id: 'json', label: 'JSON values' },
        { id: 'history', label: 'History' },
      ]
        .filter((view) => viewBelongsToSurface(view.id, surface))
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
        .filter((section) => sectionBelongsToSurface(section.id, surface))
        .filter((section) => matchesSectionQuery(section, needle))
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
      const fields = SETTINGS_SCHEMA.sections
        .filter((section) => sectionBelongsToSurface(section.id, surface))
        .flatMap((section) =>
          section.fields.map((field) => ({
            score: scoreSettingMatch(field, section, needle),
            suggestion: {
              id: `setting:${field.key}`,
              label: field.label,
              description: `${section.title} · ${field.key}`,
              group: title,
              onSelect: () => jumpToField(section.id, field.key),
            },
          })),
        )
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)
        .map((entry) => entry.suggestion);
      return [...fields, ...sections, ...views];
    },
    onSubmit: (value) => {
      const needle = value.trim().toLowerCase();
      if (!needle) return;
      // Enter jumps to the best-ranked synonym-aware match (phase 16).
      const best = SETTINGS_SCHEMA.sections
        .filter((section) => sectionBelongsToSurface(section.id, surface))
        .flatMap((section) =>
          section.fields.map((field) => ({
            section,
            field,
            score: scoreSettingMatch(field, section, needle),
          })),
        )
        .filter((entry) => entry.score > 0)
        .sort((a, b) => b.score - a.score)[0];
      if (best) jumpToField(best.section.id, best.field.key);
    },
  });

  useToolbarContributions(surface === 'appearance' ? 'appearance' : 'settings', {
    menus: {
      view: [
        {
          id: 'settings.sections',
          label: `${title} section`,
          submenu: SETTINGS_SCHEMA.sections
            .filter((section) => sectionBelongsToSurface(section.id, surface))
            .map((section) => ({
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
          label: `${title} view`,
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
              id: 'settings.view.history',
              label: 'History',
              checked: tab === 'history',
              onSelect: () => setTab('history'),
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
              id: 'settings.view.window-rules',
              label: 'Window rules',
              checked: tab === 'window-rules',
              onSelect: () => setTab('window-rules'),
            },
            {
              id: 'settings.view.context-menu',
              label: 'Context menu',
              checked: tab === 'context-menu',
              onSelect: () => setTab('context-menu'),
            },
          ].filter((item) => viewBelongsToSurface(item.id.replace('settings.view.', ''), surface)),
        },
      ],
      panel: {
        label: title,
        items: [
          {
            id: 'settings.save',
            label: `Save ${title.toLowerCase()}`,
            icon: Save,
            disabled: !dirty || Object.keys(errors).length > 0 || saveMutation.isPending,
            onSelect: () => void persist(values, true),
          },
          {
            id: 'settings.search',
            label: `Search ${title.toLowerCase()}…`,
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
            label: `Reset all ${title.toLowerCase()}`,
            icon: RotateCcw,
            onSelect: resetAll,
          },
        ],
      },
    },
    context: [
      {
        id: 'settings.save',
        label: `Save ${title.toLowerCase()}`,
        icon: Save,
        disabled: !dirty || Object.keys(errors).length > 0 || saveMutation.isPending,
        onSelect: () => void persist(values, true),
      },
      {
        id: 'settings.reset-all',
        label: `Reset all ${title.toLowerCase()}`,
        icon: RotateCcw,
        onSelect: resetAll,
      },
    ],
    actions: [
      {
        id: 'settings.save',
        label: dirty
          ? `Save ${title.toLowerCase()} (unsaved changes)`
          : `Save ${title.toLowerCase()}`,
        icon: Save,
        disabled: !dirty || Object.keys(errors).length > 0 || saveMutation.isPending,
        onSelect: () => void persist(values, true),
      },
      {
        id: 'settings.search',
        label: `Search ${title.toLowerCase()}`,
        icon: Search,
        onSelect: () => setSearchOpen(true),
      },
    ],
    // Profile scope + version live in the status bar (titlebar/status
    // contributions), not a secondary header inside the panel.
    status: [
      {
        id: 'settings.state',
        label: dirty ? 'Unsaved changes' : autosave ? 'Autosave on' : 'Saved',
      },
      {
        id: 'settings.profile-scope',
        label: activeProfileLabel ?? t('settingsCustomStack', { defaultValue: 'Custom stack' }),
        detail: {
          description: activeProfileLabel
            ? t('settingsProfileScope', {
                profile: activeProfileLabel,
                defaultValue: `${title} for the {{profile}} profile — each profile keeps its own settings.`,
              })
            : t('settingsNoProfileScope', {
                defaultValue: `${title} for the custom stack (no profile) — each profile keeps its own settings.`,
              }),
        },
      },
      {
        id: 'settings.version',
        label: t('settingsAppVersion', {
          version: APP_VERSION,
          defaultValue: 'Dockflow version {{version}}',
        }),
      },
    ],
  });

  const navItems = settingsNavItems({
    surface,
    grouping: resolveSettingsNavGrouping(values['general.settingsNavGrouping']),
    tab,
    query,
    activeSectionId: activeSection?.id,
    isModified,
    isOwner: adminStatus.data?.isOwner,
    setSearch,
    setSectionId,
    setTab,
  });
  return {
    surface,
    title,
    t,
    session,
    adminStatus,
    values,
    search,
    setSearch,
    tab,
    setTab,
    searchOpen,
    setSearchOpen,
    pendingDanger,
    setPendingDanger,
    errors,
    isModified,
    applyValue,
    updateValue,
    resetField,
    sectionsToRender,
    navItems,
    displayValues,
    searchResultCount: searchResultKeys.length,
    activeResultIndex: searchResultKeys.length
      ? Math.min(activeResultIndex, searchResultKeys.length - 1)
      : 0,
    activeResultKey: query ? activeResultKey : null,
    moveSearchResult,
  };
}
