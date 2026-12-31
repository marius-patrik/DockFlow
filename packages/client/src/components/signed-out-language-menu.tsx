import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Earth } from '@/components/AnimatedIcon';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import { TranslationFlowItems } from './LanguageMenu-translation-flow-items';
import { useChangeLanguage } from './LanguageMenu-use-change-language';
import { useLanguageElementPlaced } from './LanguageMenu-use-language-element-placed';
import { useAvailableLanguages } from './use-available-languages';
import { useLanguageMenuLocation } from './use-language-menu-location';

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
