import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Earth } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { toast } from '@/components/ui/toast';
import { ensureLanguage } from '@/i18n';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import {
  buildTranslationReportUrl,
  translationContributionUrl,
} from '@/lib/i18n-polish/build-translation-report-url';
import { exportLanguagePack } from '@/lib/language-pack/export-language-pack';
import { importLanguagePack } from '@/lib/language-pack/import-language-pack';
import { flattenTranslations } from '@/lib/i18n-parity/flatten-translations';
import {
  installedPackLanguages,
  installLanguagePack,
  loadLanguagePacks,
  removeLanguagePack,
  setLanguagePackEnabled,
} from '@/lib/language-pack/language-pack-registry';
import type { LanguagePack } from '@/lib/language-pack/language-pack-types';
import { retitlePanels } from '@/lib/layout';
import { updateSettingsValues, useSetting } from '@/lib/settings';
import { isShellElementPlaced, type ShellRegionId } from '@/lib/shell-layout';
import { useAppStore } from '@/store/app-store';

export type LanguageMenuLocation = 'header' | 'statusbar' | 'account' | 'hidden';

export const LANGUAGES = [
  { code: 'en', label: 'English' },
  { code: 'cs', label: 'Čeština' },
  { code: 'sk', label: 'Slovenčina' },
] as const;

/** Built-in locales plus every language an installed pack offers. */
export function useAvailableLanguages(): { code: string; label: string }[] {
  const [packLanguages, setPackLanguages] = useState(() =>
    installedPackLanguages(loadLanguagePacks()),
  );
  const autoUpdate = useSetting<boolean>('general.languagePackAutoUpdate');
  useEffect(() => {
    if (autoUpdate) {
      for (const pack of loadLanguagePacks()) {
        const updateUrl = pack.manifest.dockflow?.localization?.updateUrl;
        if (!updateUrl) continue;
        void fetch(updateUrl)
          .then(async (response) => {
            if (!response.ok) return;
            const fresh = await importLanguagePack(await response.blob(), updateUrl);
            if (fresh.manifest.version !== pack.manifest.version) {
              installLanguagePack(fresh);
              window.dispatchEvent(new Event('dockflow-language-packs-changed'));
            }
          })
          .catch((error) => {
            ignoreCaughtError(
              'auto-update language pack',
              error,
              'a failed background update keeps the installed pack',
            );
          });
      }
    }
    const refresh = () => setPackLanguages(installedPackLanguages(loadLanguagePacks()));
    window.addEventListener('dockflow-language-packs-changed', refresh);
    return () => window.removeEventListener('dockflow-language-packs-changed', refresh);
  }, [autoUpdate]);
  const merged = new Map<string, string>(LANGUAGES.map((entry) => [entry.code, entry.label]));
  for (const entry of packLanguages) merged.set(entry.code, entry.label);
  return [...merged.entries()].map(([code, label]) => ({ code, label }));
}

export function useLanguageMenuLocation(): LanguageMenuLocation {
  const location = useSetting<string>('general.languageMenuLocation');
  return location === 'header' || location === 'statusbar' || location === 'hidden'
    ? location
    : 'account';
}

function useChangeLanguage() {
  const { i18n } = useTranslation();
  return (code: string | null) => {
    if (!code || code === i18n.language) return;
    // Persist through settings so it syncs localStorage + account and
    // applySettings switches i18n; retitle open tabs to match.
    updateSettingsValues({ 'general.language': code });
    fireAndForget(
      'switch language',
      ensureLanguage(code).then(() => retitlePanels()),
    );
  };
}

function LanguageSelect({ side }: { side: 'top' | 'bottom' }) {
  const { t, i18n } = useTranslation();
  const languages = useAvailableLanguages();
  const changeLanguage = useChangeLanguage();
  const current = languages.find((language) => language.code === i18n.language);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <Button
            type="button"
            variant="plain"
            size="none"
            aria-label={t('languageMenu.label')}
            className="flex h-6 cursor-pointer items-center gap-1.5 px-1 text-xs"
          >
            <Earth className="size-3.5" />
            <span>{current?.label ?? i18n.language}</span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground" />
          </Button>
        }
      />
      <DropdownMenuContent side={side} align="end" className="w-max min-w-44 max-w-72">
        {languages.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ms-auto" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <TranslationFlowItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Community translation flow (UX §19): report a string or contribute. */
function TranslationFlowItems() {
  const { t, i18n } = useTranslation();
  const sourceUrl = useSetting<string>('general.languagePackSourceUrl');
  const payload = useSetting<string>('general.languagePackPayload');
  const installedPacks = loadLanguagePacks();
  const exportPack = (pack: (typeof installedPacks)[number]) => {
    const blob = exportLanguagePack(pack, {
      payload: payload === 'flat' ? 'flat' : 'canonical',
    });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url;
    anchor.download = `${pack.manifest.name}-${pack.manifest.version}.vsix`;
    anchor.click();
    URL.revokeObjectURL(url);
  };
  const changeLanguage = useChangeLanguage();
  const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  const install = async (blob: Blob, source: string) => {
    try {
      // Validate against the English source catalogue (coverage,
      // placeholder inventory) and harvest l10n source-as-key files.
      const catalogueMessages = flattenTranslations((await import('@/i18n/en')).default);
      const sourceCatalogue = Object.fromEntries(
        Object.entries(catalogueMessages).map(([key, text]) => [text, key]),
      );
      const pack = await importLanguagePack(blob, source, {
        catalogueMessages,
        sourceCatalogue,
      });
      installLanguagePack(pack);
      window.dispatchEvent(new Event('dockflow-language-packs-changed'));
      const languageId = pack.manifest.contributes.localizations[0]?.languageId ?? 'en';
      toast.success(
        t('languageMenu.packInstalled', { name: pack.manifest.name, language: languageId }),
      );
      changeLanguage(languageId);
      await ensureLanguage(languageId);
    } catch (error) {
      toast.error(
        t('languageMenu.packFailed', {
          reason: error instanceof Error ? error.message : String(error),
        }),
      );
    }
  };
  // Runtime-editable locale files, compile-free (row 85): export the
  // active built-in locale as a pack, edit its JSON, reinstall it.
  const exportBuiltin = async () => {
    const code = ['en', 'cs', 'sk'].includes(i18n.language) ? i18n.language : 'en';
    const bundle =
      code === 'cs'
        ? (await import('@/i18n/cs')).default
        : code === 'sk'
          ? (await import('@/i18n/sk')).default
          : (await import('@/i18n/en')).default;
    const label = LANGUAGES.find((entry) => entry.code === code)?.label ?? code;
    const pack: LanguagePack = {
      manifest: {
        name: `dockflow-language-pack-${code}`,
        displayName: label,
        publisher: 'dockflow',
        version: '0.1.0',
        engines: { vscode: '^1.90.0', dockflow: '>=0.1.0' },
        categories: ['Language Packs'],
        contributes: {
          localizations: [
            {
              languageId: code,
              languageName: label,
              localizedLanguageName: label,
              translations: [
                { id: 'dockflow.dockflow', path: `./translations/${code}.i18n.json` },
              ],
            },
          ],
        },
        dockflow: { localization: { formatVersion: 1, messageFormat: 'vscode' } },
      },
      messages: { [code]: flattenTranslations(bundle) },
      messageFormat: 'vscode',
      source: 'built-in',
      installedAt: Date.now(),
      enabled: true,
    };
    exportPack(pack);
  };
  const installFromSource = () => {
    if (sourceUrl?.trim()) {
      void fetch(sourceUrl)
        .then(async (response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          await install(await response.blob(), sourceUrl);
        })
        .catch((error: unknown) =>
          toast.error(
            t('languageMenu.packFailed', {
              reason: error instanceof Error ? error.message : String(error),
            }),
          ),
        );
      return;
    }
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.vsix,.zip,.i18n.json,.icu.json,.json';
    input.onchange = () => {
      const file = input.files?.[0];
      if (file) void install(file, file.name);
    };
    input.click();
  };
  return (
    <>
      <DropdownMenuItem onClick={installFromSource}>
        {t('languageMenu.installPack')}
      </DropdownMenuItem>
      {installedPacks.map((pack) => {
        const id = `${pack.manifest.publisher}.${pack.manifest.name}`;
        const changed = () =>
          window.dispatchEvent(new Event('dockflow-language-packs-changed'));
        return (
          <DropdownMenuSub key={id}>
            <DropdownMenuSubTrigger>{pack.manifest.name}</DropdownMenuSubTrigger>
            <DropdownMenuSubContent>
              <DropdownMenuItem onClick={() => exportPack(pack)}>
                {t('languageMenu.exportPack', { name: pack.manifest.name })}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  setLanguagePackEnabled(id, !pack.enabled);
                  changed();
                  void ensureLanguage(i18n.language);
                }}
              >
                {t(pack.enabled ? 'languageMenu.disablePack' : 'languageMenu.enablePack', {
                  name: pack.manifest.name,
                })}
              </DropdownMenuItem>
              <DropdownMenuItem
                onClick={() => {
                  removeLanguagePack(id);
                  changed();
                  void ensureLanguage(i18n.language);
                }}
              >
                {t('languageMenu.removePack', { name: pack.manifest.name })}
              </DropdownMenuItem>
            </DropdownMenuSubContent>
          </DropdownMenuSub>
        );
      })}
      <DropdownMenuItem onClick={() => void exportBuiltin()}>
        {t('languageMenu.exportBuiltin', { language: i18n.language })}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => open(buildTranslationReportUrl({ locale: i18n.language }))}>
        {t('languageMenu.reportIssue')}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => open(translationContributionUrl(i18n.language))}>
        {t('languageMenu.contribute')}
      </DropdownMenuItem>
    </>
  );
}

/** Language submenu inside the account dropdown (= account, signed in). */
function useLanguageElementPlaced(): boolean {
  return useAppStore(
    (state) =>
      state.shellLayoutCustomized && isShellElementPlaced(state.shellLayout, 'language-menu'),
  );
}

export function AccountLanguageMenu() {
  const location = useLanguageMenuLocation();
  const placed = useLanguageElementPlaced();
  const { t, i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  const languages = useAvailableLanguages();
  if (placed || location !== 'account') return null;
  const current = languages.find((language) => language.code === i18n.language);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Earth className="size-4 text-muted-foreground" /> {t('languageMenu.label')}
        <span className="ms-auto text-xs text-muted-foreground">{current?.label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-max min-w-44 max-w-72">
        {languages.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ms-auto" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <TranslationFlowItems />
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** Language menu beside Sign in (= account, signed out). */
export function SignedOutLanguageMenu() {
  const location = useLanguageMenuLocation();
  const placed = useLanguageElementPlaced();
  const { t, i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  const languages = useAvailableLanguages();
  if (placed || location !== 'account') return null;
  const current = languages.find((language) => language.code === i18n.language);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton size="sm" tooltip={t('languageMenu.label')}>
            <Earth className="size-4 text-muted-foreground" />
            <span>{t('languageMenu.label')}</span>
            <span className="ms-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              {current?.label}
            </span>
            <ChevronDown className="size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
          </SidebarMenuButton>
        }
      />
      <DropdownMenuContent
        side="right"
        align="end"
        sideOffset={4}
        className="w-max min-w-44 max-w-72"
      >
        {languages.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ms-auto" /> : null}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <TranslationFlowItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Language menu as a shell-layout element for any region. */
export function ShellLanguageMenu({ region }: { region: ShellRegionId }) {
  const { t, i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  const languages = useAvailableLanguages();
  if (region === 'sidebar') {
    const current = languages.find((language) => language.code === i18n.language);
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <SidebarMenuButton size="sm" tooltip={t('languageMenu.label')}>
              <Earth className="size-4 text-muted-foreground" />
              <span>{t('languageMenu.label')}</span>
              <span className="ms-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                {current?.label}
              </span>
              <ChevronDown className="size-3.5 shrink-0 text-muted-foreground group-data-[collapsible=icon]:hidden" />
            </SidebarMenuButton>
          }
        />
        <DropdownMenuContent
          side="right"
          align="end"
          sideOffset={4}
          className="w-max min-w-44 max-w-72"
        >
          {languages.map((language) => (
            <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
              {language.label}
              {i18n.language === language.code ? <Check className="ms-auto" /> : null}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <TranslationFlowItems />
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <Tip content={t('languageMenu.label')}>
      <span>
        <LanguageSelect side={region === 'statusbar' ? 'top' : 'bottom'} />
      </span>
    </Tip>
  );
}
