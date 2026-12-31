import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { BlenderSceneDocument } from '../../functions/scene-types';
import {
  highlightScript,
  normalizeScripting,
  SCRIPTING_CATALOGUE,
  searchAddons,
  searchApiDocs,
} from '../../functions/scripting';
import type { ScriptingOperatorInput } from '../../functions/scripting-operators';

/** Scripting section (slice 36, §18): text editor, console, add-on
 * manager, API search and info log. Execution runs server-side
 * through blender.scriptingOperator in the sandboxed interpreter. */
interface Props {
  document: BlenderSceneDocument;
  onOperator: (input: ScriptingOperatorInput) => void;
}

const inputClass = 'h-9 w-full rounded-md border border-input bg-background px-2 text-sm';
const tokenClass: Record<string, string> = {
  keyword: 'text-primary',
  string: 'text-success',
  number: 'text-warning',
  comment: 'text-muted-foreground italic',
  name: '',
  plain: '',
};

export function ScriptingProperties({ document, onOperator }: Props) {
  const { t } = useTranslation();
  const scripting = useMemo(() => normalizeScripting(structuredClone(document)), [document]);
  const active =
    scripting.texts.find((text) => text.id === scripting.activeTextId) ?? scripting.texts[0];
  const [draft, setDraft] = useState(active?.source ?? '');
  const [consoleLine, setConsoleLine] = useState('');
  const [addonQuery, setAddonQuery] = useState('');
  const [apiQuery, setApiQuery] = useState('bpy.ops');
  const [template, setTemplate] = useState<string>('operator');
  const [find, setFind] = useState('');
  const [replace, setReplace] = useState('');

  const activeSource = active?.source ?? '';
  useEffect(() => {
    setDraft(activeSource);
  }, [activeSource]);

  const addons = searchAddons(scripting, addonQuery).slice(0, 10);
  const apiDocs = searchApiDocs(apiQuery).slice(0, 5);
  const tokens = useMemo(() => highlightScript(draft.slice(0, 4000)), [draft]);
  const lineCount = draft ? draft.split('\n').length : 0;

  return (
    <div className="space-y-3 border-t border-border p-3">
      <p className="text-xs font-medium text-muted-foreground">
        {t('blenderScripting.title')} · {scripting.registered.length}{' '}
        {t('blenderScripting.registered')} · {scripting.addons.filter((a) => a.enabled).length}/
        {scripting.addons.length} {t('blenderScripting.addons')}
      </p>
      <div className="flex flex-wrap gap-1">
        {scripting.texts.slice(0, 8).map((text) => (
          <Button
            key={text.id}
            size="sm"
            variant={text.id === active?.id ? 'default' : 'outline'}
            onClick={() => onOperator({ operator: 'updateText', textId: text.id })}
          >
            {text.name}
          </Button>
        ))}
        <Button size="sm" variant="outline" onClick={() => onOperator({ operator: 'addText' })}>
          {t('blenderScripting.addText')}
        </Button>
      </div>
      <label className="block text-xs text-muted-foreground">
        {active?.name ?? ''} · {lineCount} {t('blenderScripting.lines')}
        <Textarea
          className="mt-1 h-40 w-full rounded-md border border-input bg-background p-2 font-mono text-xs"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          spellCheck={false}
          aria-label={active?.name ?? t('blenderScripting.title')}
        />
      </label>
      <pre className="max-h-24 overflow-auto rounded-md bg-muted p-2 font-mono text-xs" aria-hidden>
        {withContentKeys(tokens, (token) => `${token.kind}:${token.text}`).map(
          ({ key, item: token }) => (
            <span key={key} className={tokenClass[token.kind]}>
              {token.text}
            </span>
          ),
        )}
      </pre>
      <div className="flex flex-wrap gap-1">
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            active && onOperator({ operator: 'updateText', textId: active.id, source: draft })
          }
        >
          {t('blenderScripting.save')}
        </Button>
        <Button
          size="sm"
          onClick={() =>
            active && onOperator({ operator: 'runText', textId: active.id, source: draft })
          }
        >
          {t('blenderScripting.run')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => active && onOperator({ operator: 'headlessRun', textId: active.id })}
        >
          {t('blenderScripting.headless')}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => active && onOperator({ operator: 'toggleTrust', textId: active.id })}
        >
          {t('blenderScripting.trusted')}: {active?.trusted ? 'on' : 'off'}
        </Button>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'toggleAutoRun' })}
        >
          {t('blenderScripting.autoRun')}: {scripting.trust.autoRunEnabled ? 'on' : 'off'}
        </Button>
      </div>
      <div className="grid grid-cols-3 gap-1">
        <ChoiceSelect
          className={inputClass}
          value={template}
          onValueChange={(event) => setTemplate(event)}
          aria-label={t('blenderScripting.template')}
        >
          {SCRIPTING_CATALOGUE.templates.map((kind) => (
            <option key={kind} value={kind}>
              {kind}
            </option>
          ))}
        </ChoiceSelect>
        <Button
          size="sm"
          variant="outline"
          onClick={() => onOperator({ operator: 'insertTemplate', template })}
        >
          {t('blenderScripting.insertTemplate')}
        </Button>
        <span className="text-xs text-muted-foreground">
          {scripting.handlers.length} handlers · {scripting.timers.length} timers ·{' '}
          {scripting.keymaps.length} keymaps
        </span>
      </div>
      <div className="grid grid-cols-3 gap-1">
        <Input
          className={inputClass}
          value={find}
          onChange={(event) => setFind(event.target.value)}
          placeholder={t('blenderScripting.find')}
          aria-label={t('blenderScripting.find')}
        />
        <Input
          className={inputClass}
          value={replace}
          onChange={(event) => setReplace(event.target.value)}
          placeholder={t('blenderScripting.replace')}
          aria-label={t('blenderScripting.replace')}
        />
        <Button
          size="sm"
          variant="outline"
          onClick={() =>
            active && onOperator({ operator: 'findReplace', textId: active.id, find, replace })
          }
        >
          {t('blenderScripting.findReplace')}
        </Button>
      </div>
      <label className="block text-xs text-muted-foreground">
        {t('blenderScripting.console')}
        <span className="mt-1 flex gap-1">
          <Input
            className={inputClass}
            value={consoleLine}
            onChange={(event) => setConsoleLine(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter' && consoleLine.trim()) {
                onOperator({ operator: 'runConsole', source: consoleLine });
                setConsoleLine('');
              }
            }}
            placeholder={t('blenderScripting.consolePlaceholder')}
            aria-label={t('blenderScripting.console')}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => {
              if (!consoleLine.trim()) return;
              onOperator({ operator: 'runConsole', source: consoleLine });
              setConsoleLine('');
            }}
          >
            {t('blenderScripting.run')}
          </Button>
        </span>
      </label>
      <div className="space-y-1">
        <p className="text-xs font-medium text-muted-foreground">{t('blenderScripting.log')}</p>
        {withContentKeys(
          scripting.infoLog.slice(-8),
          (entry) => `${entry.level}:${entry.message}`,
        ).map(({ key, item: entry }) => (
          <p key={key} className="truncate text-xs text-muted-foreground">
            {entry.level}: {entry.message}
          </p>
        ))}
      </div>
      <Input
        className={inputClass}
        value={addonQuery}
        onChange={(event) => setAddonQuery(event.target.value)}
        placeholder={t('blenderScripting.searchAddons')}
        aria-label={t('blenderScripting.searchAddons')}
      />
      <div className="space-y-1">
        {addons.map((addon) => (
          <label key={addon.id} className="flex items-center gap-2 text-xs text-muted-foreground">
            <Checkbox
              checked={addon.enabled}
              onCheckedChange={() => onOperator({ operator: 'toggleAddon', addonId: addon.id })}
            />
            <span className="min-w-0 truncate">
              {addon.name} {addon.version} · {addon.category}
            </span>
          </label>
        ))}
      </div>
      <Input
        className={inputClass}
        value={apiQuery}
        onChange={(event) => setApiQuery(event.target.value)}
        placeholder={t('blenderScripting.apiSearch')}
        aria-label={t('blenderScripting.apiSearch')}
      />
      <div className="space-y-1">
        {apiDocs.map((entry) => (
          <p key={entry.path} className="truncate text-xs text-muted-foreground">
            {entry.path} — {entry.description}
          </p>
        ))}
      </div>
    </div>
  );
}
