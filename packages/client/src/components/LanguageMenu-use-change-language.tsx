import { useTranslation } from 'react-i18next';
import { ensureLanguage } from '@/i18n';
import { fireAndForget } from '@/lib/caught-error/fire-and-forget';
import { retitlePanels } from '@/lib/layout';
import { updateSettingsValues } from '@/lib/update-settings-values';

export function useChangeLanguage() {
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
