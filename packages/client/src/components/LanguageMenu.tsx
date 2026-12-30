import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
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
import {
  buildTranslationReportUrl,
  translationContributionUrl,
} from '@/lib/i18n-polish/build-translation-report-url';
import { exportLanguagePack } from '@/lib/language-pack/export-language-pack';
import { importLanguagePack } from '@/lib/language-pack/import-language-pack';
import {
  installedPackLanguages,
  installLanguagePack,
  loadLanguagePacks,
} from '@/lib/language-pack/language-pack-registry';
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
export { AccountLanguageMenu } from './account-language-menu';
export { ShellLanguageMenu } from './shell-language-menu';
export { SignedOutLanguageMenu } from './signed-out-language-menu';
