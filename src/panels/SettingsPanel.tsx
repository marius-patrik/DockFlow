import Editor from '@monaco-editor/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { Pin, PinOff, Save } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ArrowDown, ArrowUp, RotateCcw, Search, Settings, X } from '@/components/AnimatedIcon';
import { ColorPicker } from '@/components/ColorPicker';
import { PANEL_ICONS } from '@/components/panel-icons';
import { ThemeEditor } from '@/components/ThemeEditor';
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
import { useSession } from '@/lib/auth-client';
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
import { useMonacoTheme } from '@/lib/monaco';
import { useOmnibarContribution } from '@/lib/omnibar';
import {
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
  validateSettings,
} from '@/lib/settings';
import { useToolbarContributions } from '@/lib/toolbar';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';
import { useAppStore } from '@/store/app-store';

/**
 * Settings panel: the form is rendered dynamically from `settings.json`
 * (project root). Values persist in localStorage instantly and, when
 * signed in, per-account in Postgres via the `settings` tRPC router.
 * On sign-in the newer copy (by updatedAt) wins.
 */
export function SettingsPanel() {
  const { t } = useTranslation();
  const monacoTheme = useMonacoTheme();
  const trpc = useTRPC();
  const { data: session } = useSession();
  const [values, setValues] = useState<SettingsValues>(() => loadLocalSettings().values);
  const [savedValues, setSavedValues] = useState<SettingsValues>(values);
  const [localUpdatedAt, setLocalUpdatedAt] = useState<string | null>(
    () => loadLocalSettings().updatedAt,
  );
  const [sectionId, setSectionId] = useState(SETTINGS_SCHEMA.sections[0]?.id ?? '');
  const [search, setSearch] = useState('');
  const [tab, setTab] = useState('form');
  const [searchOpen, setSearchOpen] = useState(false);
  const serverAppliedFor = useRef<string | null>(null);
  const autosaveTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const errors = useMemo(() => validateSettings(values), [values]);
  const dirty = useMemo(
    () => JSON.stringify(values) !== JSON.stringify(savedValues),
    [values, savedValues],
  );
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
        'general.shellLayout': extras['general.shellLayout'] ?? null,
      };
      const updatedAt = new Date().toISOString();
      saveLocalSettings(next, updatedAt);
      setLocalUpdatedAt(updatedAt);
      setSavedValues(next);
      applySettings(next);
      if (session) {
        try {
          const result = await saveMutation.mutateAsync({ data: next });
          saveLocalSettings(next, result.updatedAt);
          setLocalUpdatedAt(result.updatedAt);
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

  // On sign-in: server copy wins if newer than the local copy.
  // biome-ignore lint/correctness/useExhaustiveDependencies: run once per signed-in user; values/localUpdatedAt read at merge time only
  useEffect(() => {
    if (!session || !serverSettings.data) return;
    if (serverAppliedFor.current === session.user.id) return;
    serverAppliedFor.current = session.user.id;
    const { data, updatedAt } = serverSettings.data;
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

  const updateValue = (key: string, value: unknown) => {
    const next = { ...values, [key]: value };
    setValues(next);
    applySettings(next);
    if (autosave || key === 'general.autosave') {
      if (autosaveTimer.current) clearTimeout(autosaveTimer.current);
      autosaveTimer.current = setTimeout(() => {
        if (Object.keys(validateSettings(next)).length === 0) void persist(next, false);
      }, 600);
    }
  };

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
  const visibleSections = SETTINGS_SCHEMA.sections
    .map((section) => ({
      ...section,
      fields: query
        ? section.fields.filter(
            (field) =>
              field.label.toLowerCase().includes(query) ||
              field.key.toLowerCase().includes(query) ||
              (field.description ?? '').toLowerCase().includes(query),
          )
        : section.fields,
    }))
    .filter((section) => section.fields.length > 0);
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

  const navItems: { id: string; label: string; active: boolean; onSelect: () => void }[] = [
    ...SETTINGS_SCHEMA.sections.map((section) => ({
      id: `section-${section.id}`,
      label: section.title,
      active: tab === 'form' && !query && activeSection?.id === section.id,
      onSelect: () => {
        setSearch('');
        setSectionId(section.id);
        setTab('form');
      },
    })),
    {
      id: 'view-theme',
      label: 'Theme',
      active: tab === 'theme',
      onSelect: () => setTab('theme'),
    },
    {
      id: 'view-pinned',
      label: 'Pinned panels',
      active: tab === 'pinned',
      onSelect: () => setTab('pinned'),
    },
    {
      id: 'view-keybindings',
      label: 'Keybindings',
      active: tab === 'keybindings',
      onSelect: () => setTab('keybindings'),
    },
    {
      id: 'view-shell-layout',
      label: 'Edit shell layout',
      active: false,
      onSelect: () => useAppStore.getState().setShellEditMode(true),
    },
    {
      id: 'view-json',
      label: 'JSON values',
      active: tab === 'json',
      onSelect: () => setTab('json'),
    },
  ];

  return (
    <div className="flex h-full min-h-0">
      <nav
        aria-label="Settings sections"
        className="flex w-44 shrink-0 flex-col gap-0.5 overflow-y-auto border-r border-border p-2"
      >
        {navItems.map((item) => (
          <button
            key={item.id}
            type="button"
            aria-current={item.active || undefined}
            className={cn(
              'rounded-md px-2 py-1.5 text-left text-sm transition-colors hover:bg-accent hover:text-accent-foreground',
              item.active
                ? 'bg-accent font-medium text-accent-foreground'
                : 'text-muted-foreground',
            )}
            onClick={item.onSelect}
          >
            {item.label}
          </button>
        ))}
      </nav>
      <div className="flex min-w-0 flex-1 flex-col">
        {!session ? (
          <Alert className="m-3 mb-0">
            <AlertTitle>Signed out</AlertTitle>
            <AlertDescription>
              Settings are stored in this browser only. Sign in to sync them to your account.
            </AlertDescription>
          </Alert>
        ) : null}

        {tab === 'theme' ? (
          <ScrollArea className="min-h-0 flex-1">
            <ThemeEditor />
          </ScrollArea>
        ) : tab === 'pinned' ? (
          <ScrollArea className="min-h-0 flex-1">
            <PinnedPanelsEditor />
          </ScrollArea>
        ) : tab === 'keybindings' ? (
          <ScrollArea className="min-h-0 flex-1">
            <KeybindingsEditor />
          </ScrollArea>
        ) : tab === 'json' ? (
          <div className="min-h-0 flex-1">
            <Editor
              language="json"
              theme={monacoTheme}
              value={JSON.stringify(values, null, 2)}
              options={{ readOnly: true, minimap: { enabled: false }, fontSize: 13 }}
            />
          </div>
        ) : (
          <ScrollArea className="min-h-0 flex-1">
            <div className="mx-auto max-w-2xl space-y-8 p-4">
              {sectionsToRender.length === 0 ? (
                <p className="text-sm text-muted-foreground">No settings match “{search}”.</p>
              ) : null}
              {sectionsToRender.map((section) => (
                <FieldSet key={section.id}>
                  <div>
                    <FieldLegend>{section.title}</FieldLegend>
                    {section.description ? (
                      <p className="text-sm text-muted-foreground">{section.description}</p>
                    ) : null}
                  </div>
                  <FieldGroup>
                    {section.fields.map((field) => (
                      <SettingFieldControl
                        key={field.key}
                        field={field}
                        value={values[field.key]}
                        error={errors[field.key]}
                        onChange={(value) => updateValue(field.key, value)}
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
    </div>
  );
}

function PinnedPanelsEditor() {
  const pinnedPanels = useAppStore((state) => state.pinnedPanels);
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
    <div className="mx-auto max-w-2xl space-y-4 p-4">
      <div>
        <h3 className="text-sm font-medium">Pinned panels</h3>
        <p className="text-sm text-muted-foreground">
          Pinned panels appear in the sidebar, in this order. Unpinned panels still open from the
          command palette and menus.
        </p>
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
}

function KeybindingsEditor() {
  useKeybindingsVersion();
  const [capturing, setCapturing] = useState<string | null>(null);
  const [conflict, setConflict] = useState<string | null>(null);
  const commands = listCommands();
  const categories = [...new Set(commands.map((command) => command.category))];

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
        setConflict(
          `${formatBinding(binding)} is already bound to ${conflicts.map((c) => c.label).join(', ')}`,
        );
        return;
      }
      setConflict(null);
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
  const unbind = (commandId: string) => {
    updateSettingsValues({
      'keybindings.overrides': { ...getBindingOverrides(), [commandId]: '' },
    });
  };

  return (
    <div className="mx-auto max-w-2xl space-y-6 p-4">
      <div className="flex items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-medium">Keybindings</h3>
          <p className="text-sm text-muted-foreground">
            Click a binding, then press the new key combination. Esc cancels.
          </p>
          {conflict ? <p className="mt-1 text-sm text-destructive">{conflict}</p> : null}
        </div>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => updateSettingsValues({ 'keybindings.overrides': {} })}
        >
          <RotateCcw /> Reset all
        </Button>
      </div>
      {categories.map((category) => (
        <div key={category} className="space-y-1">
          <p className="text-xs font-medium tracking-wide text-muted-foreground uppercase">
            {category}
          </p>
          {commands
            .filter((command) => command.category === category)
            .map((command) => {
              const binding = bindingFor(command.id);
              return (
                <div
                  key={command.id}
                  className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
                >
                  <span className="min-w-0 flex-1 truncate text-sm">{command.label}</span>
                  <Button
                    variant={capturing === command.id ? 'default' : 'outline'}
                    size="sm"
                    className="min-w-24 font-mono"
                    onClick={() => {
                      setConflict(null);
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
}

function SettingFieldControl({
  field,
  value,
  error,
  onChange,
}: {
  field: SettingField;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}) {
  const id = `setting-${field.key}`;
  const horizontal = field.type === 'boolean';

  return (
    <Field
      orientation={horizontal ? 'horizontal' : 'vertical'}
      data-invalid={Boolean(error)}
      data-setting-key={field.key}
    >
      <FieldContent>
        <FieldLabel htmlFor={id}>{field.label}</FieldLabel>
        {field.description ? <FieldDescription>{field.description}</FieldDescription> : null}
        <p className="font-mono text-[11px] text-muted-foreground">{field.key}</p>
      </FieldContent>
      <div className={cn(horizontal ? 'ml-auto' : 'w-full')}>
        {renderControl(field, id, value, onChange)}
      </div>
      {error ? <FieldError>{error}</FieldError> : null}
    </Field>
  );
}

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
        <ColorPicker
          id={id}
          value={typeof value === 'string' ? value : '#000000'}
          label={field.label}
          className="w-full"
          inputClassName="flex-1"
          onChange={onChange}
        />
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
