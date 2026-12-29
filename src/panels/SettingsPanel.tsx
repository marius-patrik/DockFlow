import { lazy, Suspense, useEffect, useRef } from 'react';
import { ChevronDown, ChevronUp, Search, X } from '@/components/AnimatedIcon';
import { PanelLoading } from '@/components/PanelStates';
import { KeybindingsEditor } from '@/components/settings/KeybindingsEditor';
import { PinnedPanelsEditor } from '@/components/settings/PinnedPanelsEditor';
import { SettingsDialogs } from '@/components/settings/SettingsDialogs';
import { SettingsForm } from '@/components/settings/SettingsForm';
import { SettingsHistoryView } from '@/components/settings/SettingsHistoryView';
import { SettingsNav } from '@/components/settings/SettingsNav';
import { WindowRulesEditor } from '@/components/settings/WindowRulesEditor';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { APP_VERSION } from '@/lib/help/app-version';
import type { SettingsValues } from '@/lib/settings';
import { loadSettingsHistory } from '@/lib/settings-history/settings-history-store';
import type { SettingsSurface } from '@/lib/settings-surface';
import { isEditableTarget } from '@/lib/undo/is-editable-target';
import { isUndoShortcut } from '@/lib/undo/is-undo-shortcut';
import { useAppSearchInputVisible } from '@/lib/use-app-search-input';
import { useAppStore } from '@/store/app-store';
import {
  ContextMenuEditor,
  LanguageServersSettings,
  ProfileStackEditor,
  ThemeEditor,
  useSettingsPanel,
} from './SettingsPanel/use-settings-panel';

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

const HostAccessAdmin = lazy(() =>
  import('@/components/HostAccessAdmin').then((module) => ({
    default: module.HostAccessAdmin,
  })),
);

const RemoteServerSettings = lazy(() =>
  import('@/components/RemoteServerSwitcher').then((module) => ({
    default: module.RemoteServerSettings,
  })),
);

function ViewFallback({ label }: { label: string }) {
  return <PanelLoading label={label} />;
}

/**
 * Preferences / Appearance panels: the form is rendered dynamically from `settings.yaml`
 * (project root). Values persist in localStorage instantly and, when
 * signed in, per-account in Postgres via the `settings` tRPC router.
 * On sign-in the newer copy (by updatedAt) wins.
 */
export function SettingsPanel({ surface = 'preferences' }: { surface?: SettingsSurface } = {}) {
  const showSearchInput = useAppSearchInputVisible();
  const core = useSettingsPanel(surface);
  const {
    t,
    title,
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
    activeProfileLabel,
    errors,
    isModified,
    applyValue,
    updateValue,
    resetField,
    sectionsToRender,
    navItems,
    displayValues,
    searchResultCount,
    activeResultIndex,
    activeResultKey,
    moveSearchResult,
  } = core;
  const panelRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    // mod+z scope is the focused surface (§12): in Preferences/
    // Appearance it reverts the last recorded settings change;
    // editable targets keep their native text undo.
    const onKeyDown = (event: KeyboardEvent) => {
      if (!panelRef.current?.contains(event.target as Node)) return;
      if (!isUndoShortcut(event, isEditableTarget(event.target))) return;
      const latest = loadSettingsHistory()[0];
      if (!latest) return;
      event.preventDefault();
      updateValue(latest.key, latest.before);
      toast.add({ type: 'success', title: t('dataLoss.settingReverted') });
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [t, updateValue]);
  return (
    <div ref={panelRef} className="flex h-full min-h-0">
      <SettingsNav items={navItems} />
      {/* min-h-0: without it this column's min-content height can exceed
          the panel, pushing the scroll container past the bottom
          edge so the last row stays clipped even at max scroll. */}
      <div className="flex min-h-0 min-w-0 flex-1 flex-col">
        {!session ? (
          <Alert className="m-3 mb-0">
            <AlertTitle>{t('settingsForm.signedOut', { defaultValue: 'Signed out' })}</AlertTitle>
            <AlertDescription>
              {t('settingsForm.signedOutDescription', {
                title,
                defaultValue:
                  '{{title}} are stored in this browser only. Sign in to sync them to your account.',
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
        <p className="flex flex-wrap items-baseline justify-between gap-x-4 border-b border-border px-6 py-2 text-xs text-muted-foreground">
          <span>
            {activeProfileLabel
              ? t('settingsProfileScope', {
                  profile: activeProfileLabel,
                  defaultValue: `${title} for the {{profile}} profile — each profile keeps its own settings.`,
                })
              : t('settingsNoProfileScope', {
                  defaultValue: `${title} for the custom stack (no profile) — each profile keeps its own settings.`,
                })}
          </span>
          <span data-app-version="" className="shrink-0 tabular-nums">
            {t('settingsAppVersion', {
              version: APP_VERSION,
              defaultValue: 'Dockflow version {{version}}',
            })}
          </span>
        </p>

        {tab === 'form' && (showSearchInput || search) ? (
          <div className="flex items-center gap-2 border-b border-border px-6 py-2">
            <div className="relative min-w-0 flex-1">
              <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === 'Enter') {
                    event.preventDefault();
                    moveSearchResult(event.shiftKey ? -1 : 1);
                  } else if (event.key === 'ArrowDown') {
                    event.preventDefault();
                    moveSearchResult(1);
                  } else if (event.key === 'ArrowUp') {
                    event.preventDefault();
                    moveSearchResult(-1);
                  } else if (event.key === 'Escape' && search) {
                    event.preventDefault();
                    setSearch('');
                  }
                }}
                placeholder={t('settingsForm.searchPlaceholder', {
                  title,
                  defaultValue: 'Search all {{title}}…',
                })}
                aria-label={t('settingsForm.searchPlaceholder', {
                  title,
                  defaultValue: 'Search all {{title}}',
                })}
                className="pl-8"
              />
            </div>
            {search.trim() ? (
              <>
                <span role="status" className="shrink-0 text-xs text-muted-foreground tabular-nums">
                  {searchResultCount === 0
                    ? t('settingsForm.searchNoResults', { defaultValue: '0 results' })
                    : t('settingsForm.searchResultPosition', {
                        current: activeResultIndex + 1,
                        total: searchResultCount,
                        defaultValue: '{{current}} of {{total}}',
                      })}
                </span>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7 shrink-0"
                  disabled={searchResultCount === 0}
                  aria-label={t('settingsForm.searchPrevious', { defaultValue: 'Previous result' })}
                  onClick={() => moveSearchResult(-1)}
                >
                  <ChevronUp className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7 shrink-0"
                  disabled={searchResultCount === 0}
                  aria-label={t('settingsForm.searchNext', { defaultValue: 'Next result' })}
                  onClick={() => moveSearchResult(1)}
                >
                  <ChevronDown className="size-4" />
                </Button>
                <Button
                  type="button"
                  size="icon"
                  variant="ghost"
                  className="size-7 shrink-0"
                  aria-label={t('settingsForm.clearSearch', { defaultValue: 'Clear search' })}
                  onClick={() => setSearch('')}
                >
                  <X className="size-4" />
                </Button>
              </>
            ) : null}
          </div>
        ) : null}
        {/* Native overflow-y-auto scroll containers (canonical app
            scrollbar: themed, at the edge, stable gutter + edge
            shadows from src/scrollbars.css) — the Base UI ScrollArea
            overlay thumb floated over the content. */}
        {tab === 'profiles' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading profiles…" />}>
              <ProfileStackEditor />
            </Suspense>
          </div>
        ) : tab === 'theme' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading theme editor…" />}>
              <ThemeEditor />
            </Suspense>
          </div>
        ) : tab === 'pinned' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <PinnedPanelsEditor />
          </div>
        ) : tab === 'window-rules' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <WindowRulesEditor />
          </div>
        ) : tab === 'keybindings' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <KeybindingsEditor />
          </div>
        ) : tab === 'context-menu' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading context menu editor…" />}>
              <ContextMenuEditor />
            </Suspense>
          </div>
        ) : tab === 'host-access' && adminStatus.data?.isOwner ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading host access…" />}>
              <HostAccessAdmin />
            </Suspense>
          </div>
        ) : tab === 'remote-servers' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading remote servers…" />}>
              <RemoteServerSettings />
            </Suspense>
          </div>
        ) : tab === 'language-servers' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading language servers…" />}>
              <LanguageServersSettings />
            </Suspense>
          </div>
        ) : tab === 'history' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <SettingsHistoryView onRevert={updateValue} />
          </div>
        ) : tab === 'json' ? (
          <div className="min-h-0 flex-1">
            <Suspense fallback={<ViewFallback label="Loading JSON view…" />}>
              <JsonValuesView values={values} />
            </Suspense>
          </div>
        ) : (
          <SettingsForm
            sections={sectionsToRender}
            values={displayValues}
            errors={errors}
            activeResultKey={activeResultKey}
            search={search}
            isModified={isModified}
            onChange={updateValue}
            onReset={resetField}
            onClearSearch={() => setSearch('')}
          />
        )}
      </div>
      <SettingsDialogs
        searchOpen={searchOpen}
        onSearchOpenChange={setSearchOpen}
        search={search}
        onSearchChange={setSearch}
        onShowMatches={() => {
          setTab('form');
          setSearchOpen(false);
        }}
        pendingDanger={pendingDanger}
        onPendingDangerChange={setPendingDanger}
        onConfirmDanger={(pending) => applyValue(pending.field.key, pending.value)}
      />
    </div>
  );
}
