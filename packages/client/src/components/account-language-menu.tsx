import { useTranslation } from 'react-i18next';
import { Check, Earth } from '@/components/AnimatedIcon';
import {
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
} from '@/components/ui/dropdown-menu';
import { TranslationFlowItems } from './LanguageMenu-translation-flow-items';
import { useChangeLanguage } from './LanguageMenu-use-change-language';
import { useLanguageElementPlaced } from './LanguageMenu-use-language-element-placed';
import { useAvailableLanguages } from './use-available-languages';
import { useLanguageMenuLocation } from './use-language-menu-location';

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
