import { useTranslation } from 'react-i18next';
import { Check, Earth } from '@/components/AnimatedIcon';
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
    void i18n.changeLanguage(code).then(() => retitlePanels());
  };
}

function LanguageSelect({ side }: { side: 'top' | 'bottom' }) {
  const { i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  return (
    <span className="flex items-center gap-1.5">
      <Earth className="size-3.5" />
      <Select value={i18n.language} onValueChange={changeLanguage}>
        <SelectTrigger
          size="sm"
          className="h-6 border-none bg-transparent px-1 text-xs shadow-none"
          aria-label="Language"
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

/** Language menu in the titlebar (= header). */
export function TitlebarLanguageMenu() {
  const location = useLanguageMenuLocation();
  if (location !== 'header') return null;
  return (
    <Tip content="Language">
      <span>
        <LanguageSelect side="bottom" />
      </span>
    </Tip>
  );
}

/** Language menu in the status bar (= statusbar). */
export function StatusBarLanguageMenu() {
  const location = useLanguageMenuLocation();
  if (location !== 'statusbar') return null;
  return <LanguageSelect side="top" />;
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
  const { i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  if (placed || location !== 'account') return null;
  const current = LANGUAGES.find((language) => language.code === i18n.language);
  return (
    <DropdownMenuSub>
      <DropdownMenuSubTrigger>
        <Earth /> Language
        <span className="ml-auto text-xs text-muted-foreground">{current?.label}</span>
      </DropdownMenuSubTrigger>
      <DropdownMenuSubContent className="w-44">
        {LANGUAGES.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ml-auto" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuSubContent>
    </DropdownMenuSub>
  );
}

/** Language menu beside Sign in (= account, signed out). */
export function SignedOutLanguageMenu() {
  const location = useLanguageMenuLocation();
  const placed = useLanguageElementPlaced();
  const { i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  if (placed || location !== 'account') return null;
  const current = LANGUAGES.find((language) => language.code === i18n.language);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        render={
          <SidebarMenuButton tooltip="Language">
            <Earth />
            <span>Language</span>
            <span className="ml-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
              {current?.label}
            </span>
          </SidebarMenuButton>
        }
      />
      <DropdownMenuContent side="right" align="end" sideOffset={4} className="w-44">
        {LANGUAGES.map((language) => (
          <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
            {language.label}
            {i18n.language === language.code ? <Check className="ml-auto" /> : null}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

/** Language menu as a shell-layout element for any region. */
export function ShellLanguageMenu({ region }: { region: ShellRegionId }) {
  const { i18n } = useTranslation();
  const changeLanguage = useChangeLanguage();
  if (region === 'sidebar') {
    const current = LANGUAGES.find((language) => language.code === i18n.language);
    return (
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <SidebarMenuButton tooltip="Language">
              <Earth />
              <span>Language</span>
              <span className="ml-auto text-xs text-muted-foreground group-data-[collapsible=icon]:hidden">
                {current?.label}
              </span>
            </SidebarMenuButton>
          }
        />
        <DropdownMenuContent side="right" align="end" sideOffset={4} className="w-44">
          {LANGUAGES.map((language) => (
            <DropdownMenuItem key={language.code} onClick={() => changeLanguage(language.code)}>
              {language.label}
              {i18n.language === language.code ? <Check className="ml-auto" /> : null}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>
    );
  }
  return (
    <Tip content="Language">
      <span>
        <LanguageSelect side={region === 'statusbar' ? 'top' : 'bottom'} />
      </span>
    </Tip>
  );
}
