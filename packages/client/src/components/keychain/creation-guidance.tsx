import { useTranslation } from 'react-i18next';
import { itemCreationGuidance } from '@/lib/keychain-guidance/item-creation-guidance';
import type { KeychainItemType } from '@/lib/keychain-types';

/** Per-type guidance at the top of the editor while an item is new. */
export function CreationGuidance({ type }: { type: KeychainItemType }) {
  const { t } = useTranslation();
  const guidance = itemCreationGuidance(type);
  return (
    <div className="flex flex-col gap-1 rounded-md border border-border bg-muted/40 p-2.5">
      <p className="text-xs font-medium">{t(guidance.purposeKey)}</p>
      <ul className="list-disc ps-4 text-xs text-muted-foreground">
        {guidance.stepKeys.map((key) => (
          <li key={key}>{t(key)}</li>
        ))}
      </ul>
    </div>
  );
}
