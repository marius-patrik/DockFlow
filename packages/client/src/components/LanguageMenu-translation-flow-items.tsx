import { useTranslation } from 'react-i18next';
import { DropdownMenuItem } from '@/components/ui/dropdown-menu';
import { toast } from '@/components/ui/toast';
import { ensureLanguage } from '@/i18n';
import { buildTranslationReportUrl } from '@/lib/i18n-polish/build-translation-report-url';
import { translationContributionUrl } from '@/lib/i18n-polish/translation-contribution-url';
import { exportLanguagePack } from '@/lib/language-pack/export-language-pack';
import { importLanguagePack } from '@/lib/language-pack/import-language-pack';
import { installLanguagePack } from '@/lib/language-pack/install-language-pack';
import { loadLanguagePacks } from '@/lib/language-pack/load-language-packs';
import { useSetting } from '@/lib/use-setting';
import { useChangeLanguage } from './LanguageMenu-use-change-language';

/** Community translation flow (UX §19): report a string or contribute. */
export function TranslationFlowItems() {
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
      const pack = await importLanguagePack(blob, source);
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
      {installedPacks.map((pack) => (
        <DropdownMenuItem key={pack.manifest.name} onClick={() => exportPack(pack)}>
          {t('languageMenu.exportPack', { name: pack.manifest.name })}
        </DropdownMenuItem>
      ))}
      <DropdownMenuItem onClick={() => open(buildTranslationReportUrl({ locale: i18n.language }))}>
        {t('languageMenu.reportIssue')}
      </DropdownMenuItem>
      <DropdownMenuItem onClick={() => open(translationContributionUrl(i18n.language))}>
        {t('languageMenu.contribute')}
      </DropdownMenuItem>
    </>
  );
}
