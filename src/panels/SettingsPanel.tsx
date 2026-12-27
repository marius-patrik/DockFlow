import Editor from '@monaco-editor/react';
import { useMutation, useQuery } from '@tanstack/react-query';
import { RotateCcw, Save, Search } from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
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
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { toast } from '@/components/ui/toast';
import { useSession } from '@/lib/auth-client';
import '@/lib/monaco';
import {
  applySettings,
  defaultValues,
  loadLocalSettings,
  mergeWithDefaults,
  SETTINGS_SCHEMA,
  type SettingField,
  type SettingsValues,
  saveLocalSettings,
  validateSettings,
} from '@/lib/settings';
import { useTRPC } from '@/lib/trpc';
import { cn } from '@/lib/utils';

/**
 * Settings panel: the form is rendered dynamically from `settings.json`
 * (project root). Values persist in localStorage instantly and, when
 * signed in, per-account in Postgres via the `settings` tRPC router.
 * On sign-in the newer copy (by updatedAt) wins.
 */
export function SettingsPanel() {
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
    async (next: SettingsValues, notify: boolean) => {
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
    if (
      key === 'general.language' ||
      key === 'appearance.accentColor' ||
      key === 'general.omnibarLocation'
    )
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

  return (
    <div className="flex h-full min-h-0 flex-col">
      {!session ? (
        <Alert className="m-3 mb-0">
          <AlertTitle>Signed out</AlertTitle>
          <AlertDescription>
            Settings are stored in this browser only. Sign in to sync them to your account.
          </AlertDescription>
        </Alert>
      ) : null}

      <Tabs value={tab} onValueChange={(value) => setTab(String(value))} className="min-h-0 flex-1">
        <TabsList className="mx-3 mt-3">
          <TabsTrigger value="form">Form</TabsTrigger>
          <TabsTrigger value="json">JSON values</TabsTrigger>
        </TabsList>
        <TabsContent value="form" className="min-h-0">
          <div className="flex h-full min-h-0">
            <nav className="flex w-52 shrink-0 flex-col gap-2 border-r p-2">
              <div className="relative">
                <Search className="absolute top-1/2 left-2 size-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  value={search}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Search settings…"
                  className="h-8 pl-8"
                />
              </div>
              <div className="flex items-center gap-1">
                <Button
                  size="sm"
                  className="flex-1"
                  disabled={!dirty || Object.keys(errors).length > 0 || saveMutation.isPending}
                  onClick={() => void persist(values, true)}
                >
                  <Save /> Save
                </Button>
                <Button variant="ghost" size="sm" onClick={resetAll}>
                  <RotateCcw /> Reset all
                </Button>
              </div>
              {dirty ? <Badge variant="secondary">Unsaved changes</Badge> : null}
              {autosave ? <Badge variant="outline">Autosave on</Badge> : null}
              <div className="space-y-1">
                {SETTINGS_SCHEMA.sections.map((section) => (
                  <Button
                    key={section.id}
                    variant={section.id === activeSection?.id ? 'secondary' : 'ghost'}
                    size="sm"
                    className="w-full justify-start"
                    onClick={() => setSectionId(section.id)}
                  >
                    {section.title}
                  </Button>
                ))}
              </div>
            </nav>
            <ScrollArea className="min-w-0 flex-1">
              <div className="mx-auto max-w-2xl space-y-8 p-4">
                {sectionsToRender.length === 0 ? (
                  <p className="text-sm text-muted-foreground">No settings match “{search}”.</p>
                ) : null}
                {sectionsToRender.map((section) => (
                  <FieldSet key={section.id}>
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <FieldLegend>{section.title}</FieldLegend>
                        {section.description ? (
                          <p className="text-sm text-muted-foreground">{section.description}</p>
                        ) : null}
                      </div>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => resetSection(section.fields)}
                      >
                        <RotateCcw /> Reset section
                      </Button>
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
          </div>
        </TabsContent>
        <TabsContent value="json" className="min-h-0">
          <Editor
            language="json"
            theme="vs-dark"
            value={JSON.stringify(values, null, 2)}
            options={{ readOnly: true, minimap: { enabled: false }, fontSize: 13 }}
          />
        </TabsContent>
      </Tabs>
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
    <Field orientation={horizontal ? 'horizontal' : 'vertical'} data-invalid={Boolean(error)}>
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
        <div className="flex items-center gap-2">
          <Input
            id={id}
            type="color"
            className="h-9 w-14 cursor-pointer p-1"
            value={typeof value === 'string' ? value : '#000000'}
            onChange={(event) => onChange(event.target.value)}
          />
          <Input
            value={typeof value === 'string' ? value : ''}
            placeholder="#rrggbb"
            className="font-mono"
            onChange={(event) => onChange(event.target.value)}
          />
        </div>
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
