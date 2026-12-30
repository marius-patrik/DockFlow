import { ArrowDown, ArrowUp } from '@dockflow/lib/components/AnimatedIcon';
import { Tip } from '@dockflow/lib/components/Tip';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Label } from '@dockflow/lib/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@dockflow/lib/components/ui/select';
import { Switch } from '@dockflow/lib/components/ui/switch';
import { PANEL_IDS } from '@dockflow/lib/panel-ids';
import type { WindowRule } from '@dockflow/lib/window-manager/window-rules';
import {
  matchWindowRule,
  SNAP_ZONES,
  validateWindowRule,
} from '@dockflow/lib/window-manager/window-rules';
import type { SnapZone } from '@dockflow/lib/window-manager/window-types';
import { memo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getPreferencesHost } from '../preferences-host/get-preferences-host';

const NONE = '__none__';

interface Draft {
  originalMatch: string | null;
  match: string;
  mode: 'floating' | 'tiled';
  snapZone: string;
  alwaysOnTop: boolean;
  workspaceId: string;
}

const emptyDraft: Draft = {
  originalMatch: null,
  match: '',
  mode: 'floating',
  snapZone: NONE,
  alwaysOnTop: false,
  workspaceId: NONE,
};

function draftOf(rule: WindowRule): Draft {
  return {
    originalMatch: rule.match,
    match: rule.match,
    mode: rule.mode,
    snapZone: rule.snapZone ?? NONE,
    alwaysOnTop: rule.alwaysOnTop ?? false,
    workspaceId: rule.workspaceId ?? NONE,
  };
}

/**
 * Window-rules editor (desktop-tiling slice 3): full CRUD over the
 * general customisation data that decides how a panel opens — glob
 * match, floating/tiled, snap zone, always-on-top, workspace — plus
 * a match tester showing which rule wins for a panel id. Rules are
 * the same data the context menu and `window.rule-*` commands write.
 */
export const WindowRulesEditor = memo(function WindowRulesEditor() {
  const { t } = useTranslation();
  const host = getPreferencesHost();
  const { clearWindowRule, reorderWindowRule, setWindowRule, updateWindowRule } = host.windowRules;
  const meta = host.windowRules.useWindowsMeta();
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [submitted, setSubmitted] = useState(false);
  const [testPanelId, setTestPanelId] = useState('');

  const rule: WindowRule = {
    match: draft.match,
    mode: draft.mode,
    ...(draft.snapZone !== NONE ? { snapZone: draft.snapZone as SnapZone } : {}),
    ...(draft.alwaysOnTop ? { alwaysOnTop: true } : {}),
    ...(draft.workspaceId !== NONE ? { workspaceId: draft.workspaceId } : {}),
  };
  const errors = validateWindowRule(rule, meta.rules, draft.originalMatch ?? undefined);
  const winner = testPanelId.trim() ? matchWindowRule(meta.rules, testPanelId.trim()) : null;

  const save = () => {
    setSubmitted(true);
    if (errors.length > 0) return;
    if (draft.originalMatch) updateWindowRule(draft.originalMatch, rule);
    else setWindowRule(rule);
    setDraft(emptyDraft);
    setSubmitted(false);
  };

  return (
    <div className="box-border w-full min-w-0 max-w-4xl space-y-4 px-6 pt-5 pb-10">
      <div>
        <h3 className="text-sm font-medium">
          {t('windowManager.rules.title', { defaultValue: 'Window rules' })}
        </h3>
        <p className="text-sm text-muted-foreground">
          {t('windowManager.rules.description', {
            defaultValue:
              'Decide how a panel opens: floating or tiled, snapped to a zone, always on top, or on a chosen workspace. Match an exact panel id or a glob where * matches any run (editor:*, browser:*). The most specific rule wins; order breaks ties.',
          })}
        </p>
      </div>

      <div className="grid gap-1">
        {meta.rules.length === 0 ? (
          <p className="text-sm text-muted-foreground">
            {t('windowManager.rules.empty', {
              defaultValue: 'No window rules yet — panels open where they were left.',
            })}
          </p>
        ) : (
          meta.rules.map((entry, index) => (
            <div
              key={entry.match}
              className="flex items-center gap-2 rounded-md border border-border px-2 py-1.5"
            >
              <code className="min-w-0 flex-1 truncate text-sm">{entry.match}</code>
              <span className="text-xs text-muted-foreground">
                {t(`windowManager.mode.${entry.mode}`, { defaultValue: entry.mode })}
                {entry.snapZone ? ` · ${entry.snapZone}` : ''}
                {entry.alwaysOnTop
                  ? ` · ${t('windowManager.alwaysOnTop', { defaultValue: 'Always on top' })}`
                  : ''}
                {entry.workspaceId
                  ? ` · ${
                      meta.workspaces.find((slot) => slot.id === entry.workspaceId)?.name ??
                      entry.workspaceId
                    }`
                  : ''}
              </span>
              <Tip content={t('windowManager.rules.moveUp', { defaultValue: 'Move up' })}>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Move up"
                  className="size-7"
                  disabled={index === 0}
                  onClick={() => reorderWindowRule(entry.match, -1)}
                >
                  <ArrowUp className="size-3.5" />
                </Button>
              </Tip>
              <Tip content={t('windowManager.rules.moveDown', { defaultValue: 'Move down' })}>
                <Button
                  variant="ghost"
                  size="icon"
                  aria-label="Move down"
                  className="size-7"
                  disabled={index === meta.rules.length - 1}
                  onClick={() => reorderWindowRule(entry.match, 1)}
                >
                  <ArrowDown className="size-3.5" />
                </Button>
              </Tip>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setDraft(draftOf(entry));
                  setSubmitted(false);
                }}
              >
                {t('windowManager.rules.edit', { defaultValue: 'Edit' })}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => clearWindowRule(entry.match)}>
                {t('windowManager.rules.delete', { defaultValue: 'Delete rule' })}
              </Button>
            </div>
          ))
        )}
      </div>

      <div className="space-y-3 rounded-md border border-border p-3">
        <h4 className="text-sm font-medium">
          {draft.originalMatch
            ? t('windowManager.rules.editTitle', { defaultValue: 'Edit rule' })
            : t('windowManager.rules.addTitle', { defaultValue: 'Add rule' })}
        </h4>
        <div className="flex flex-wrap items-end gap-3">
          <div className="grid gap-1">
            <Label htmlFor="window-rule-match">
              {t('windowManager.rules.match', { defaultValue: 'Panel id or glob' })} *
            </Label>
            <Input
              id="window-rule-match"
              className="w-56"
              value={draft.match}
              placeholder="editor:*"
              list="window-rule-panels"
              aria-required
              aria-invalid={submitted && errors.includes('match-required')}
              onChange={(event) => setDraft({ ...draft, match: event.target.value })}
            />
            <datalist id="window-rule-panels">
              {PANEL_IDS.map((id) => (
                <option key={id} value={id}>
                  {host.panelTitle(id)}
                </option>
              ))}
            </datalist>
          </div>
          <div className="grid gap-1">
            <Label>{t('windowManager.rules.mode', { defaultValue: 'Opens' })}</Label>
            <Select
              value={draft.mode}
              onValueChange={(value) =>
                setDraft({ ...draft, mode: value as Draft['mode'], snapZone: NONE })
              }
            >
              <SelectTrigger className="h-8 w-36">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="floating">
                  {t('windowManager.mode.floating', { defaultValue: 'Floating' })}
                </SelectItem>
                <SelectItem value="tiled">
                  {t('windowManager.mode.tiled', { defaultValue: 'Tiled' })}
                </SelectItem>
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label>{t('windowManager.rules.snapZone', { defaultValue: 'Snap zone' })}</Label>
            <Select
              value={draft.snapZone}
              disabled={draft.mode !== 'floating'}
              onValueChange={(value) => value && setDraft({ ...draft, snapZone: value })}
            >
              <SelectTrigger className="h-8 w-40">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>
                  {t('windowManager.rules.noSnap', { defaultValue: 'No snap' })}
                </SelectItem>
                {SNAP_ZONES.map((zone) => (
                  <SelectItem key={zone} value={zone}>
                    {zone}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="grid gap-1">
            <Label>{t('windowManager.rules.workspace', { defaultValue: 'Workspace' })}</Label>
            <Select
              value={draft.workspaceId}
              onValueChange={(value) => value && setDraft({ ...draft, workspaceId: value })}
            >
              <SelectTrigger className="h-8 w-44">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={NONE}>
                  {t('windowManager.rules.currentWorkspace', {
                    defaultValue: 'Current workspace',
                  })}
                </SelectItem>
                {meta.workspaces.map((slot) => (
                  <SelectItem key={slot.id} value={slot.id}>
                    {slot.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <div className="flex items-center gap-2 pb-1">
            <Switch
              id="window-rule-on-top"
              checked={draft.alwaysOnTop}
              onCheckedChange={(checked) => setDraft({ ...draft, alwaysOnTop: checked })}
            />
            <Label htmlFor="window-rule-on-top">
              {t('windowManager.alwaysOnTop', { defaultValue: 'Always on top' })}
            </Label>
          </div>
        </div>
        {submitted && errors.length > 0 ? (
          <p role="alert" className="text-sm text-destructive">
            {errors
              .map((error) => t(`windowManager.rules.error.${error}`, { defaultValue: error }))
              .join(' ')}
          </p>
        ) : null}
        <div className="flex gap-2">
          <Button size="sm" onClick={save}>
            {draft.originalMatch
              ? t('windowManager.rules.save', { defaultValue: 'Save rule' })
              : t('windowManager.rules.add', { defaultValue: 'Add rule' })}
          </Button>
          {draft.originalMatch ? (
            <Button
              size="sm"
              variant="ghost"
              onClick={() => {
                setDraft(emptyDraft);
                setSubmitted(false);
              }}
            >
              {t('windowManager.rules.cancel', { defaultValue: 'Cancel' })}
            </Button>
          ) : null}
        </div>
      </div>

      <div className="flex flex-wrap items-end gap-3">
        <div className="grid gap-1">
          <Label htmlFor="window-rule-test">
            {t('windowManager.rules.test', { defaultValue: 'Test a panel id' })}
          </Label>
          <Input
            id="window-rule-test"
            className="w-56"
            value={testPanelId}
            placeholder="editor:packages/client/src/App.tsx"
            onChange={(event) => setTestPanelId(event.target.value)}
          />
        </div>
        {testPanelId.trim() ? (
          <p className="pb-1 text-sm text-muted-foreground">
            {winner
              ? t('windowManager.rules.testWinner', {
                  match: winner.match,
                  mode: winner.mode,
                  defaultValue: 'Rule {{match}} wins — opens {{mode}}.',
                })
              : t('windowManager.rules.testNone', {
                  defaultValue: 'No rule matches — opens where it was left.',
                })}
          </p>
        ) : null}
      </div>
    </div>
  );
});
