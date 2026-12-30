import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useEffect, useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ShortcutChips } from '@/components/ShortcutChips';
import { Button } from '@/components/ui/button';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { removeScopedMirror } from '@/lib/account-mirror/remove-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { useSession } from '@/lib/auth-client';
import { bindingLabel } from '@/lib/binding-label';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { dismissFeatureTip } from '@/lib/feature-tips/dismiss-feature-tip';
import { markFeatureTipShown } from '@/lib/feature-tips/mark-feature-tip-shown';
import { optOutFeatureTips } from '@/lib/feature-tips/opt-out-feature-tips';
import { parseFeatureTipState } from '@/lib/feature-tips/parse-feature-tip-state';
import { pickFeatureTip } from '@/lib/feature-tips/pick-feature-tip';
import { openPanel, PANEL_IDS, type PanelId, panelTitle } from '@/lib/layout';
import { listCommands } from '@/lib/list-commands';
import { appDiscovery } from '@/lib/personalised-start/app-discovery';
import { greetingPeriod } from '@/lib/personalised-start/greeting-period';
import { parseUsedApps } from '@/lib/personalised-start/parse-used-apps';
import { personalisedStartVisible } from '@/lib/personalised-start/personalised-start-visible';
import { recordUsedApps } from '@/lib/personalised-start/record-used-apps';
import { shortcutOfTheDay } from '@/lib/personalised-start/shortcut-of-the-day';
import { runCommandById } from '@/lib/run-command-by-id';
import { updateSettingsValues } from '@/lib/update-settings-values';
import { useSetting } from '@/lib/use-setting';
import { useAppStore } from '@/store/app-store';

const STORAGE_KEY = 'dockflow-feature-tips-v1';
const PERSONALISED_KEY = 'dockflow-personalised-start-v1';
const USED_APPS_KEY = 'dockflow-used-apps-v1';

function localDay(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

function loadState() {
  try {
    return parseFeatureTipState(readScopedMirror(STORAGE_KEY));
  } catch {
    return parseFeatureTipState(null);
  }
}

function loadUsedApps(): string[] {
  try {
    return parseUsedApps(readScopedMirror(USED_APPS_KEY));
  } catch (error) {
    ignoreCaughtError('read used apps', error, 'an unreadable used-apps list reads as empty');
    return [];
  }
}

function loadPersonalisedHidden(): boolean {
  try {
    return readScopedMirror(PERSONALISED_KEY) === 'hidden';
  } catch (error) {
    ignoreCaughtError(
      'read personalised start visibility',
      error,
      'an unreadable visibility flag reads as shown',
    );
    return false;
  }
}

/**
 * Returning-user launchpad lines (UX §1/§2): a personalised start —
 * time-aware greeting with the account name/avatar, the shortcut of
 * the day, and a local-only discovery self-check ("you've used X of
 * Y apps") with the next unopened app as the nudge — above the
 * feature discovery rotation (phase 22): one subtle "did you know"
 * line, at most one tip per day, dismissible forever, opt-out in
 * place, never modal. Semantic theme tokens only, so every profile
 * restyles it as data.
 */
export function FeatureTipLine({ onOpenPalette }: { onOpenPalette: () => void }) {
  const { t } = useTranslation();
  const [today] = useState(() => localDay(new Date()));
  const [state, setState] = useState(loadState);
  const [legacyHidden, setLegacyHidden] = useState(loadPersonalisedHidden);
  const personalisedSetting = useSetting('workbench.personalisedStart.enabled');
  const personalisedHidden = !personalisedStartVisible(
    // An untouched default (true) must not override a legacy Hide
    // before migration below runs; only an explicit value counts.
    legacyHidden && personalisedSetting === true ? undefined : personalisedSetting,
    legacyHidden,
  );
  const tip = pickFeatureTip(state, today);
  const { data: session } = useSession();
  const panelMru = useAppStore((store) => store.panelMru);
  // Monotonic local record: the capped panel MRU evicts apps behind
  // file-tab entries, which would drop the self-check count and
  // re-suggest apps already used. Seed from the MRU, then only grow.
  const [usedApps, setUsedApps] = useState(loadUsedApps);
  useEffect(() => {
    setUsedApps((current) => recordUsedApps(current, panelMru, PANEL_IDS));
  }, [panelMru]);
  useEffect(() => {
    try {
      writeScopedMirror(USED_APPS_KEY, JSON.stringify(usedApps));
    } catch {
      // Storage unavailable: the count still holds for this session.
    }
  }, [usedApps]);
  const discovery = useMemo(() => appDiscovery(usedApps, PANEL_IDS), [usedApps]);
  const shortcut = useMemo(
    () =>
      shortcutOfTheDay(
        listCommands().filter((command) => command.handler && bindingLabel(command.id)),
        today,
      ),
    [today],
  );
  const period = greetingPeriod(new Date().getHours());
  const firstName = session?.user?.name?.trim().split(/\s+/)[0];

  useEffect(() => {
    try {
      writeScopedMirror(STORAGE_KEY, JSON.stringify(state));
    } catch {
      // Storage unavailable (private mode): the tip still shows once.
    }
  }, [state]);

  useEffect(() => {
    if (tip) setState((current) => markFeatureTipShown(current, tip.id, today));
  }, [tip, today]);

  // Migrate a legacy Hide into the setting once, so Preferences is
  // the single reversible switch from then on.
  useEffect(() => {
    if (!legacyHidden) return;
    updateSettingsValues({ 'workbench.personalisedStart.enabled': false });
    setLegacyHidden(false);
    try {
      removeScopedMirror(PERSONALISED_KEY);
    } catch {
      // Storage unavailable: the setting still carries the choice.
    }
  }, [legacyHidden]);

  const hidePersonalised = () => {
    updateSettingsValues({ 'workbench.personalisedStart.enabled': false });
  };

  const tryIt = () => {
    if (!tip) return;
    const { destination } = tip;
    if (destination.kind === 'palette') onOpenPalette();
    else if (destination.kind === 'panel') openPanel(destination.panelId as PanelId);
    else runCommandById(destination.commandId);
  };

  if (!tip && personalisedHidden) return null;

  return (
    <div className="pointer-events-auto flex max-w-2xl flex-col items-center gap-1 text-sm text-muted-foreground">
      {!personalisedHidden ? (
        <div
          data-personalised-start
          className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
        >
          {session?.user?.image ? (
            <img src={session.user.image} alt="" className="size-5 rounded-full object-cover" />
          ) : null}
          <span className="font-medium text-foreground">
            {firstName
              ? t(`personalisedStart.${period}Named`, {
                  name: firstName,
                  defaultValue:
                    period === 'morning'
                      ? `Good morning, ${firstName}`
                      : period === 'afternoon'
                        ? `Good afternoon, ${firstName}`
                        : `Good evening, ${firstName}`,
                })
              : t(`personalisedStart.${period}`, {
                  defaultValue:
                    period === 'morning'
                      ? 'Good morning'
                      : period === 'afternoon'
                        ? 'Good afternoon'
                        : 'Good evening',
                })}
          </span>
          <span>
            {t('personalisedStart.discovery', {
              used: discovery.usedCount,
              total: discovery.totalCount,
              defaultValue: `You've used ${discovery.usedCount} of ${discovery.totalCount} apps.`,
            })}
          </span>
          {discovery.nextAppId ? (
            <Button
              variant="ghost"
              size="sm"
              onClick={() => openPanel(discovery.nextAppId as PanelId)}
            >
              {t('personalisedStart.tryApp', {
                app: panelTitle(discovery.nextAppId),
                defaultValue: `Try ${panelTitle(discovery.nextAppId)}`,
              })}
            </Button>
          ) : null}
          {shortcut ? (
            <span className="flex items-center gap-1.5">
              {t('personalisedStart.shortcutOfDay', {
                label: shortcut.label,
                defaultValue: `Shortcut of the day: ${shortcut.label}`,
              })}
              <ShortcutChips label={bindingLabel(shortcut.id)} />
            </span>
          ) : null}
          <Button variant="ghost" size="sm" onClick={hidePersonalised}>
            {t('personalisedStart.hide', { defaultValue: 'Hide' })}
          </Button>
        </div>
      ) : null}
      {tip ? (
        <div
          data-feature-tip={tip.id}
          className="flex flex-wrap items-center justify-center gap-x-2 gap-y-1"
        >
          <span className="font-medium text-foreground">{t('featureTip.heading')}</span>
          <span className="text-balance">{t(`featureTip.${tip.id}`)}</span>
          <Button variant="ghost" size="sm" onClick={tryIt}>
            {t('featureTip.tryIt')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setState((current) => dismissFeatureTip(current, tip.id))}
          >
            {t('featureTip.dismiss')}
          </Button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => setState((current) => optOutFeatureTips(current))}
          >
            {t('featureTip.optOut')}
          </Button>
        </div>
      ) : null}
    </div>
  );
}
