import {
  FormErrorSummary,
  focusFormField,
  RequiredMark,
} from '@dockflow/lib/components/FormErrorSummary';
import { Button } from '@dockflow/lib/components/ui/button';
import { collectFormErrors } from '@dockflow/lib/form-errors/collect-form-errors';
import { Plus, Sparkles, X } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  SMART_FIELDS,
  SMART_OPERATORS,
  SMART_PLAYLIST_TEMPLATES,
  type SmartField,
  type SmartOperator,
  type SmartPlaylistRules,
  type SmartRule,
} from '../../functions/music-smart-playlist';

const TEXT_FIELDS = new Set<SmartField>([
  'title',
  'artist',
  'album',
  'residency',
  'source',
  'format',
  'albumArtist',
  'composer',
  'genre',
  'musicalKey',
]);
const BOOL_FIELDS = new Set<SmartField>(['favourite', 'lossless']);

function defaultRule(): SmartRule {
  return { field: 'artist', operator: 'contains', value: '' };
}

interface SmartPlaylistBuilderProps {
  initialName?: string | undefined;
  initialRules?: SmartPlaylistRules | undefined;
  onSave: (name: string, rules: SmartPlaylistRules) => void;
  onPreview: (rules: SmartPlaylistRules) => Promise<number>;
  onCancel: () => void;
}

/** Rule builder for smart playlists (slice 5): field/operator/value
 *  rows, all/any matching, limit, live preview count. */
export function MusicSmartPlaylistBuilder({
  initialName = '',
  initialRules,
  onSave,
  onPreview,
  onCancel,
}: SmartPlaylistBuilderProps) {
  const { t } = useTranslation();
  const [name, setName] = useState(initialName);
  const [match, setMatch] = useState<'all' | 'any'>(initialRules?.match ?? 'all');
  const [rules, setRules] = useState<SmartRule[]>(initialRules?.rules ?? [defaultRule()]);
  const nextRuleId = useRef(rules.length);
  const [ruleIds, setRuleIds] = useState<number[]>(() => rules.map((_, index) => index));
  const [limit, setLimit] = useState(initialRules?.limit ? String(initialRules.limit) : '');
  const [limitBy, setLimitBy] = useState(initialRules?.limitBy ?? 'mostRecent');
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [submitted, setSubmitted] = useState(false);
  const nameErrors = submitted
    ? collectFormErrors([
        {
          fieldId: 'music-smart-playlist-name',
          label: t('music.newPlaylist'),
          message: name.trim() ? null : t('formFieldRequired'),
        },
      ])
    : [];

  const current = (): SmartPlaylistRules => ({
    match,
    rules,
    limit: limit.trim() ? Math.max(1, Number(limit) || 1) : null,
    limitBy,
  });
  const patchRule = (index: number, patch: Partial<SmartRule>) =>
    setRules((list) => list.map((rule, i) => (i === index ? { ...rule, ...patch } : rule)));

  return (
    <section className="mb-4 rounded-lg border p-3">
      <p className="mb-2 flex items-center gap-2 text-sm font-medium">
        <Sparkles className="size-4" /> {t('music.smartPlaylist')}
      </p>
      <FormErrorSummary errors={nameErrors} />
      <div className="mb-2 flex flex-wrap items-end gap-2">
        <div className="grid min-w-0 flex-1 gap-1">
          <label htmlFor="music-smart-playlist-name" className="text-xs font-medium">
            {t('music.newPlaylist')}
            <RequiredMark />
          </label>
          <input
            id="music-smart-playlist-name"
            value={name}
            aria-required
            aria-invalid={nameErrors.length > 0 || undefined}
            aria-describedby={nameErrors.length > 0 ? 'music-smart-playlist-name-error' : undefined}
            onChange={(event) => setName(event.target.value)}
            placeholder={t('music.newPlaylist')}
            className="min-w-0 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          {nameErrors[0] ? (
            <p id="music-smart-playlist-name-error" className="text-xs text-destructive">
              {nameErrors[0].message}
            </p>
          ) : null}
        </div>
        <select
          aria-label={t('a11y.matchRules')}
          value={match}
          onChange={(event) => setMatch(event.target.value as 'all' | 'any')}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="all">{t('music.smartMatchAll')}</option>
          <option value="any">{t('music.smartMatchAny')}</option>
        </select>
      </div>
      <div className="flex flex-col gap-2">
        {rules.map((rule, index) => (
          <div key={ruleIds[index]} className="flex flex-wrap items-center gap-2">
            <select
              aria-label={t('a11y.ruleField')}
              value={rule.field}
              onChange={(event) => {
                const field = event.target.value as SmartField;
                patchRule(index, {
                  field,
                  operator: TEXT_FIELDS.has(field)
                    ? 'contains'
                    : BOOL_FIELDS.has(field)
                      ? 'is'
                      : field === 'dateAddedDays' || field === 'lastPlayedDays'
                        ? 'withinDays'
                        : 'atLeast',
                  value: BOOL_FIELDS.has(field) ? true : TEXT_FIELDS.has(field) ? '' : 1,
                });
              }}
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
            >
              {SMART_FIELDS.map((field) => (
                <option key={field} value={field}>
                  {field}
                </option>
              ))}
            </select>
            <select
              aria-label={t('a11y.ruleField')}
              value={rule.operator}
              onChange={(event) =>
                patchRule(index, { operator: event.target.value as SmartOperator })
              }
              className="rounded-md border bg-background px-2 py-1.5 text-sm"
            >
              {SMART_OPERATORS.map((operator) => (
                <option key={operator} value={operator}>
                  {operator}
                </option>
              ))}
            </select>
            {BOOL_FIELDS.has(rule.field) ? (
              <select
                aria-label={t('a11y.ruleField')}
                value={String(rule.value)}
                onChange={(event) => patchRule(index, { value: event.target.value === 'true' })}
                className="rounded-md border bg-background px-2 py-1.5 text-sm"
              >
                <option value="true">true</option>
                <option value="false">false</option>
              </select>
            ) : (
              <input
                aria-label={t('a11y.ruleField')}
                value={String(rule.value)}
                inputMode={TEXT_FIELDS.has(rule.field) ? 'text' : 'numeric'}
                onChange={(event) =>
                  patchRule(index, {
                    value: TEXT_FIELDS.has(rule.field)
                      ? event.target.value
                      : Number(event.target.value) || 0,
                  })
                }
                className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
              />
            )}
            <Button
              variant="ghost"
              size="default"
              type="button"
              aria-label={t('music.removeRule')}
              disabled={rules.length === 1}
              onClick={() => {
                setRules((list) => list.filter((_, i) => i !== index));
                setRuleIds((list) => list.filter((_, i) => i !== index));
              }}
            >
              <X className="size-4" />
            </Button>
          </div>
        ))}
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <Button
          variant="plain"
          size="none"
          type="button"
          className="flex items-center gap-1 text-xs underline"
          onClick={() => {
            setRules((list) => [...list, defaultRule()]);
            setRuleIds((list) => [...list, nextRuleId.current++]);
          }}
        >
          <Plus className="size-3" /> {t('music.smartAddRule')}
        </Button>
        <label className="flex items-center gap-1 text-xs text-muted-foreground">
          {t('music.smartLimit')}
          <input
            value={limit}
            inputMode="numeric"
            onChange={(event) => setLimit(event.target.value)}
            className="w-16 rounded-md border bg-background px-2 py-1 text-sm"
          />
        </label>
        <select
          aria-label={t('a11y.playlist')}
          value={limitBy}
          onChange={(event) => setLimitBy(event.target.value as SmartPlaylistRules['limitBy'])}
          className="rounded-md border bg-background px-2 py-1.5 text-sm"
        >
          <option value="mostRecent">mostRecent</option>
          <option value="leastRecent">leastRecent</option>
          <option value="mostPlayed">mostPlayed</option>
          <option value="random">random</option>
        </select>
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          onClick={() => void onPreview(current()).then(setPreviewCount)}
        >
          {t('music.smartPreview')}
        </Button>
        {previewCount != null && (
          <span className="text-xs text-muted-foreground">
            {t('music.smartMatches', { count: previewCount })}
          </span>
        )}
        <span className="flex-1" />
        <Button
          variant="plain"
          size="none"
          type="button"
          className="text-xs underline"
          onClick={onCancel}
        >
          {t('music.browse')}
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 text-sm"
          onClick={() => {
            setSubmitted(true);
            if (!name.trim()) {
              focusFormField('music-smart-playlist-name');
              return;
            }
            onSave(name.trim(), current());
          }}
        >
          {t('music.smartSave')}
        </Button>
      </div>
    </section>
  );
}

export function MusicSmartPlaylistTemplates({
  onCreate,
}: {
  onCreate: (templateId: string, name: string) => void;
}) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col gap-1">
      <p className="text-xs font-medium text-muted-foreground">{t('music.smartTemplates')}</p>
      {SMART_PLAYLIST_TEMPLATES.map((template) => (
        <Button
          variant="ghost"
          size="default"
          key={template.id}
          type="button"
          onClick={() => onCreate(template.id, template.name)}
          className="flex items-center gap-2 rounded-md px-2 py-1.5 text-start text-sm hover:bg-muted"
        >
          <Sparkles className="size-4 shrink-0" />
          <span className="min-w-0 flex-1 truncate">{template.name}</span>
        </Button>
      ))}
    </div>
  );
}
