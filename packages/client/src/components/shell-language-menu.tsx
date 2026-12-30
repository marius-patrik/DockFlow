import { useTranslation } from 'react-i18next';
import { Check, ChevronDown, Earth } from '@/components/AnimatedIcon';
import { Tip } from '@/components/Tip';
import { Button } from '@/components/ui/button';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { SidebarMenuButton } from '@/components/ui/sidebar';
import type { ShellRegionId } from '@/lib/shell-layout';
import { TranslationFlowItems } from './LanguageMenu-translation-flow-items';
import { useChangeLanguage } from './LanguageMenu-use-change-language';
import { useAvailableLanguages } from './use-available-languages';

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
