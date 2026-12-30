import { ChevronDown, ChevronUp, X } from '@dockflow/lib/components/AnimatedIcon';
import { AppSearchInput } from '@dockflow/lib/components/AppSearchInput';
import { PanelLoading } from '@dockflow/lib/components/PanelStates';
import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { Button } from '@dockflow/lib/components/ui/button';
import { toast } from '@dockflow/lib/components/ui/toast';
import { loadSettingsHistory } from '@dockflow/lib/settings-history/settings-history-store';
import type { SettingsSurface } from '@dockflow/lib/settings-surface';
import { isEditableTarget } from '@dockflow/lib/undo/is-editable-target';
import { isUndoShortcut } from '@dockflow/lib/undo/is-undo-shortcut';
import { lazy, Suspense, useEffect, useRef } from 'react';
import type { SettingsValues } from '@/lib/settings';
import { getPreferencesHost } from './preferences-host/get-preferences-host';
import { PluginsSettings } from './SettingsPanel/lazy-editors';
import { useSettingsPanel } from './SettingsPanel/use-settings-panel';
import { KeybindingsEditor } from './settings/KeybindingsEditor';
import { PinnedPanelsEditor } from './settings/PinnedPanelsEditor';
import { SettingsDialogs } from './settings/SettingsDialogs';
import { SettingsForm } from './settings/SettingsForm';
import { SettingsHistoryView } from './settings/SettingsHistoryView';
import { SettingsNav } from './settings/SettingsNav';
import { WindowRulesEditor } from './settings/WindowRulesEditor';

const _JsonValuesView = lazy(async () => {
  const [{ default: Editor }, { useMonacoOptions, useMonacoTheme }] = await Promise.all([
    import('@monaco-editor/react'),
    import('@dockflow/plugin-code/functions/monaco'),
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

const _HostAccessAdmin = lazy(() =>
  import('@/components/HostAccessAdmin').then((module) => ({
    default: module.HostAccessAdmin,
  })),
);

const _AccountErasure = lazy(() =>
  import('@/components/AccountErasure').then((module) => ({
    default: module.AccountErasure,
  })),
);

const _WorkspaceInvites = lazy(() =>
  import('@/components/WorkspaceInvites').then((module) => ({
    default: module.WorkspaceInvites,
  })),
);

const _RemoteServerSettings = lazy(() =>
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
  const host = getPreferencesHost();
  const showSearchInput = host.useShowSearchInput();
  const {
    ThemeEditor,
    ProfileStackEditor,
    ContextMenuEditor,
    LanguageServersSettings,
    HostAccessAdmin,
    AccountErasure,
    WorkspaceInvites,
    RemoteServerSettings,
    JsonValuesView,
  } = host.subEditors;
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
              onClick={() => host.setAuthDialogOpen(true)}
            >
              {t('signIn', { defaultValue: 'Sign in' })}
            </Button>
          </Alert>
        ) : null}

        {/* Find bar (content, stays in-panel): left-anchored at the
            content column's px-6 edge, capped measure like other app
            search inputs; visibility follows general.appSearchInputs. */}
        {tab === 'form' && (showSearchInput || search) ? (
          <div className="flex items-center justify-start gap-2 border-b border-border px-6 py-2">
            <AppSearchInput
              value={search}
              onValueChange={setSearch}
              className="w-full min-w-0 max-w-md"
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
              ariaLabel={t('settingsForm.searchPlaceholder', {
                title,
                defaultValue: 'Search all {{title}}',
              })}
            />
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
        ) : tab === 'workspaces' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading workspaces…" />}>
              <WorkspaceInvites />
            </Suspense>
          </div>
        ) : tab === 'host-access' && adminStatus.data?.isOwner ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading host access…" />}>
              <HostAccessAdmin />
            </Suspense>
          </div>
        ) : tab === 'account' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading account…" />}>
              <AccountErasure />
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
        ) : tab === 'plugins' ? (
          <div className="min-h-0 min-w-0 flex-1 overflow-y-auto">
            <Suspense fallback={<ViewFallback label="Loading plugins…" />}>
              <PluginsSettings />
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
