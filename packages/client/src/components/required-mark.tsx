import { useTranslation } from 'react-i18next';

/** Visible required marker for a field label, named for screen readers. */
export function RequiredMark() {
  const { t } = useTranslation();
  return (
    <>
      {' '}
      <span aria-hidden="true" className="text-destructive">
        *
      </span>
      <span className="sr-only">({t('formRequired')})</span>
    </>
  );
}
