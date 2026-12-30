import type { useTranslation } from 'react-i18next';

export type MergeMethod = 'MERGE' | 'SQUASH' | 'REBASE';

export type Translate = ReturnType<typeof useTranslation>['t'];
