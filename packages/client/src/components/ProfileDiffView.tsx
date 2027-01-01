import { useMemo, useState } from 'react';
import { Tip } from '@/components/Tip';
import { Input } from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { buildProfileDiff, type ProfileDiffLayer } from '@/lib/profile-diff/build-profile-diff';
import { formatDiffValue } from '@/lib/profile-diff/format-diff-value';
import { ALL_FIELDS } from '@/lib/settings-schema';
import {
  expandedProfileStack,
  findProfile,
  PROFILE_EXTRA_DEFAULTS,
  type ProfileFolder,
  type ProfileState,
  SCHEMA_DEFAULTS,
} from '@/lib/theme-stack';

const FIELD_LABELS = new Map<string, string>(
  ALL_FIELDS.map((field) => [field.key, field.label]),
);
const DEFAULTS = { ...SCHEMA_DEFAULTS, ...PROFILE_EXTRA_DEFAULTS };
const STACK_TARGET = '__stack__';

/**
 * Layer diff view (styling §W): what the active stack — or any one
 * profile — changes versus the defaults, per setting, with the layer
 * that last set each key and the layers it overrode.
 */
export function ProfileDiffView({
  profiles,
  state,
}: {
  profiles: ProfileFolder[];
  state: ProfileState;
}) {
  const [target, setTarget] = useState(STACK_TARGET);
  const [query, setQuery] = useState('');

  const layers = useMemo<ProfileDiffLayer[]>(() => {
    if (target === STACK_TARGET) {
      return state.stack.flatMap((ref) => {
        if (!ref.enabled) return [];
        const doc = findProfile(state, ref.profileId)?.layers[ref.kind];
        return doc
          ? [{ profileId: ref.profileId, kind: ref.kind, label: doc.label, settings: doc.settings }]
          : [];
      });
    }
    // Expanded inheritance stack: parent layers diff first, attributed
    // to their own profile, the child overrides per key.
    return expandedProfileStack(state, target).flatMap((ref) => {
      const doc = findProfile(state, ref.profileId)?.layers[ref.kind];
      return doc
        ? [{ profileId: ref.profileId, kind: ref.kind, label: doc.label, settings: doc.settings }]
        : [];
    });
  }, [state, target]);

  const diff = useMemo(() => buildProfileDiff(layers, DEFAULTS), [layers]);
  const needle = query.trim().toLowerCase();
  const visible = needle
    ? diff.filter(
        (entry) =>
          entry.key.toLowerCase().includes(needle) ||
          (FIELD_LABELS.get(entry.settingKey) ?? '').toLowerCase().includes(needle) ||
          formatDiffValue(entry.value).toLowerCase().includes(needle),
      )
    : diff;

  return (
    <section className="space-y-3">
      <div>
        <h3 className="text-sm font-medium">What it changes</h3>
        <p className="text-sm text-muted-foreground">
          Every setting the chosen stack or profile sets differently from the defaults, with the
          layer that wins. Theme variables, icon mappings and context-menu targets diff per entry.
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Select value={target} onValueChange={(value) => setTarget(value ?? STACK_TARGET)}>
          <SelectTrigger className="w-56" aria-label="Diff target">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value={STACK_TARGET}>
              Active stack{state.activeProfileId ? ` (${state.activeProfileId})` : ''}
            </SelectItem>
            {profiles.map((profile) => (
              <SelectItem key={profile.manifest.id} value={profile.manifest.id}>
                {profile.manifest.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Input
          value={query}
          onChange={(event) => setQuery(event.target.value)}
          placeholder="Filter settings…"
          aria-label="Filter changed settings"
          className="w-52"
        />
        <span className="text-xs text-muted-foreground">
          {visible.length} of {diff.length} changed setting{diff.length === 1 ? '' : 's'}
        </span>
      </div>
      {diff.length === 0 ? (
        <p className="text-sm text-muted-foreground">
          Nothing differs from the defaults{target === STACK_TARGET ? ' — no stack is active' : ''}.
        </p>
      ) : visible.length === 0 ? (
        <p className="text-sm text-muted-foreground">No changed setting matches the filter.</p>
      ) : (
        <div className="grid gap-1">
          {visible.map((entry) => {
            const winner = entry.contributions[entry.contributions.length - 1];
            const overridden = entry.contributions.slice(0, -1);
            const label = FIELD_LABELS.get(entry.settingKey);
            const subkey =
              entry.key === entry.settingKey ? '' : entry.key.slice(entry.settingKey.length + 1);
            return (
              <div
                key={entry.key}
                className="grid grid-cols-[minmax(0,2fr)_minmax(0,3fr)_minmax(0,2fr)] items-baseline gap-2 rounded-md border border-border px-2 py-1.5 text-xs"
              >
                <span className="min-w-0">
                  <span className="block truncate font-medium">
                    {label ?? entry.settingKey}
                    {subkey ? <span className="text-muted-foreground"> · {subkey}</span> : null}
                  </span>
                  <span className="block truncate text-muted-foreground">{entry.key}</span>
                </span>
                <span className="min-w-0 truncate">
                  <span className="text-muted-foreground">
                    {formatDiffValue(entry.defaultValue)}
                  </span>
                  {' → '}
                  <Tip content={formatDiffValue(entry.value)}>
                    <span className="font-medium">{formatDiffValue(entry.value)}</span>
                  </Tip>
                </span>
                <span className="min-w-0 truncate text-muted-foreground">
                  {winner ? `${winner.label} · ${winner.kind}` : ''}
                  {overridden.length > 0 ? (
                    <Tip
                      content={`Also set by ${overridden
                        .map((c) => `${c.label} (${formatDiffValue(c.value)})`)
                        .join(', ')}`}
                    >
                      <span> · overrides {overridden.length}</span>
                    </Tip>
                  ) : null}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
