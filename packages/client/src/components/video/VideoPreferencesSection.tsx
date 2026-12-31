import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Settings2 } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { getSettingsValues } from '@/lib/get-settings-values';
import { subscribeSettings } from '@/lib/subscribe-settings';
import { updateSettingsValues } from '@/lib/update-settings-values';
import {
  diffVideoPreferences,
  exportVideoPreferences,
  groupVideoPreferences,
  importVideoPreferences,
  resetVideoPreferences,
  searchVideoPreferences,
  type VideoPreferenceArea,
  type VideoPreferenceDefinition,
  type VideoPreferenceValue,
  type VideoPreferenceValues,
  videoPreferencesFromSettings,
} from '@/lib/video-preferences';

/**
 * Video slice 16 sidebar section (parity §17 Preferences): every VLC
 * preference area over the canonical `video.*` settings keys — simple
 * view by default, searchable advanced tree with every pipeline knob,
 * per-area/all reset with confirmation, JSON import/export. Values
 * persist per account through the settings record; a profile's
 * video.json layer supplies defaults.
 */

function PreferenceEditor({
  definition,
  value,
  onChange,
}: {
  definition: VideoPreferenceDefinition;
  value: VideoPreferenceValue;
  onChange: (value: VideoPreferenceValue) => void;
}) {
  if (definition.type === 'boolean') {
    return (
      <Checkbox
        aria-label={definition.label}
        checked={value === true}
        onCheckedChange={(event) => onChange(event)}
      />
    );
  }
  if (definition.type === 'select') {
    return (
      <ChoiceSelect
        aria-label={definition.label}
        className="h-7 max-w-36 rounded-md border bg-background px-1 text-xs"
        value={String(value)}
        onValueChange={(event) => onChange(event)}
      >
        {definition.options?.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </ChoiceSelect>
    );
  }
  if (definition.type === 'number') {
    return (
      <span className="flex items-center gap-1">
        <input
          type="range"
          aria-label={definition.label}
          min={definition.min}
          max={definition.max}
          step={definition.step}
          value={Number(value)}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        <span className="w-10 text-end text-xs tabular-nums">{String(value)}</span>
      </span>
    );
  }
  return (
    <Input
      aria-label={definition.label}
      className="h-7 max-w-40 text-xs"
      value={String(value)}
      onChange={(event) => onChange(event.target.value)}
    />
  );
}

export function VideoPreferencesSection() {
  const [values, setValues] = useState<VideoPreferenceValues>(() =>
    videoPreferencesFromSettings(getSettingsValues()),
  );
  const [query, setQuery] = useState('');
  const [advanced, setAdvanced] = useState(false);
  const [confirmReset, setConfirmReset] = useState<VideoPreferenceArea | 'all' | null>(null);

  useEffect(
    () => subscribeSettings(() => setValues(videoPreferencesFromSettings(getSettingsValues()))),
    [],
  );

  const groups = useMemo(() => {
    const found = searchVideoPreferences(query).filter(
      (entry) => advanced || query.trim() || !entry.advanced,
    );
    return groupVideoPreferences(found);
  }, [query, advanced]);
  const changed = diffVideoPreferences(values);

  const apply = (next: VideoPreferenceValues) => {
    setValues(next);
    updateSettingsValues(next);
  };
  const setOne = (definition: VideoPreferenceDefinition, value: VideoPreferenceValue) =>
    apply({ ...values, [definition.key]: value });

  const exportJson = () => {
    const blob = new Blob([`${JSON.stringify(exportVideoPreferences(values), null, 2)}\n`], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = 'dockflow-video-preferences.json';
    anchor.click();
    URL.revokeObjectURL(url);
    toast.success(`Exported ${changed.length} changed preference(s)`);
  };

  const importJson = async (file: File) => {
    try {
      const result = importVideoPreferences(JSON.parse(await file.text()));
      apply(result.values);
      toast.success(
        `Imported ${result.applied.length} preference(s)` +
          (result.rejected.length ? `, ignored ${result.rejected.length} unknown` : ''),
      );
    } catch {
      toast.errorCopy({
        what: 'Those preferences were not imported',
        why: 'That file is not a video preferences JSON',
        action: 'Export preferences from Dockflow and import that file',
        preserved: 'Your current preferences are unchanged',
      });
    }
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
        <Settings2 className="size-3.5" /> Preferences
        <span className="normal-case text-muted-foreground">
          {changed.length ? `${changed.length} changed` : 'stock'}
        </span>
      </h3>
      <div className="flex gap-1">
        <Input
          className="h-7 text-xs"
          placeholder="Search preferences…"
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        <Button
          size="sm"
          variant={advanced ? 'default' : 'outline'}
          onClick={() => setAdvanced((value) => !value)}
        >
          Advanced
        </Button>
      </div>
      {groups.length === 0 ? (
        <p className="text-xs text-muted-foreground">No preferences match “{query}”.</p>
      ) : null}
      {groups.map((group) => (
        <div key={group.area} className="flex flex-col gap-1">
          <div className="flex items-center justify-between">
            <h4 className="text-xs font-medium">{group.label}</h4>
            {confirmReset === group.area ? (
              <span className="flex gap-1">
                <Button
                  size="sm"
                  variant="destructive"
                  onClick={() => {
                    apply(resetVideoPreferences(values, group.area));
                    setConfirmReset(null);
                  }}
                >
                  Reset {group.label}?
                </Button>
                <Button size="sm" variant="outline" onClick={() => setConfirmReset(null)}>
                  Cancel
                </Button>
              </span>
            ) : (
              <Button size="sm" variant="ghost" onClick={() => setConfirmReset(group.area)}>
                Reset
              </Button>
            )}
          </div>
          {group.entries.map((definition) => (
            <div key={definition.key} className="flex items-center justify-between gap-2 text-xs">
              <span>
                {definition.label}
                {values[definition.key] !== definition.default ? (
                  <span>
                    {' '}
                    •<span className="sr-only"> (changed from default)</span>
                  </span>
                ) : null}
                <span className="block text-muted-foreground">{definition.description}</span>
              </span>
              <PreferenceEditor
                definition={definition}
                value={values[definition.key] as VideoPreferenceValue}
                onChange={(value) => setOne(definition, value)}
              />
            </div>
          ))}
        </div>
      ))}
      <div className="flex flex-wrap gap-1">
        {confirmReset === 'all' ? (
          <>
            <Button
              size="sm"
              variant="destructive"
              onClick={() => {
                apply(resetVideoPreferences(values, 'all'));
                setConfirmReset(null);
              }}
            >
              Reset all preferences?
            </Button>
            <Button size="sm" variant="outline" onClick={() => setConfirmReset(null)}>
              Cancel
            </Button>
          </>
        ) : (
          <Button size="sm" variant="outline" onClick={() => setConfirmReset('all')}>
            Reset all
          </Button>
        )}
        <Button size="sm" variant="outline" onClick={exportJson}>
          Export JSON
        </Button>
        <label className="inline-flex cursor-pointer items-center rounded-md border px-2 text-xs">
          Import JSON
          <input
            type="file"
            accept="application/json,.json"
            className="hidden"
            onChange={(event) => {
              const file = event.target.files?.[0];
              if (file) void importJson(file);
              event.target.value = '';
            }}
          />
        </label>
      </div>
      <p className="text-xs text-muted-foreground">
        Also in Settings → Video. A profile can ship defaults in its video.json layer.
      </p>
    </section>
  );
}
