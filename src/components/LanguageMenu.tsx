import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Earth } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { ensureLanguage } from '@/i18n';
import {
  buildTranslationReportUrl,
  translationContributionUrl,
} from '@/lib/i18n-polish/build-translation-report-url';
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
    void ensureLanguage(code).then(() => retitlePanels());
  };
}

function LanguageSelect({ side }: { side: 'top' | 'bottom' }) {
  const { t, i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  return (
    <span className="flex items-center gap-1.5">
      <Earth className="size-3.5" />
      <Select value={i18n.language} onValueChange={changeLanguage}>
        <SelectTrigger
          size="sm"
          className="h-6 border-none bg-transparent px-1 text-xs shadow-none"
          aria-label={t('languageMenu.label')}
        >
          <SelectValue />
        </SelectTrigger>
        <SelectContent side={side} align="end">
          {LANGUAGES.map((language) => (
            <SelectItem key={language.code} value={language.code}>
              {language.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </span>
  );
}

/** Community translation flow (UX §19): report a string or contribute. */
function TranslationFlowItems() {
  const { t, i18n } = useTranslation();
  const open = (url: string) => window.open(url, '_blank', 'noopener,noreferrer');
  return (
    <>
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
  if (placed || location !== 'account') return null;
  const current = LANGUAGES.find((language) => language.code === i18n.language);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Earth className="size-4 text-muted-foreground" /> {t('languageMenu.label')}
        <span className="ms-auto text-xs text-muted-foreground">{current?.label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-max min-w-44 max-w-72">
        {LANGUAGES.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ms-auto" /> : null}
          </DropdownMenuItem>
        ))}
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
  if (placed || location !== 'account') return null;
  const current = LANGUAGES.find((language) => language.code === i18n.language);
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
        {LANGUAGES.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ms-auto" /> : null}
          </DropdownMenuItem>
        ))}
        <TranslationFlowItems />
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Language menu as a shell-layout element for any region. */
export function ShellLanguageMenu({ region }: { region: ShellRegionId }) {
  const { t, i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  if (region === 'sidebar') {
    const current = LANGUAGES.find((language) => language.code === i18n.language);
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
          {LANGUAGES.map((language) => (
            <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
              {language.label}
              {i18n.language === language.code ? <Check className="ms-auto" /> : null}
            </DropdownMenuItem>
          ))}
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
