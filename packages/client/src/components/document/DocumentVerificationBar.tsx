import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import { XIcon } from 'lucide-animated';
import { useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { fixtureCoverage } from '@/lib/document/fixture-coverage';
import { FIXTURE_CORPUS } from '@/lib/document/verification';

/**
 * Verification bar (§24): fixture-corpus coverage across every parity
 * section and the named-verification rule — a parity box flips only
 * with a named fixture/test/manual check.
 */
export function DocumentVerificationBar({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation();
  const coverage = useMemo(() => fixtureCoverage(), []);

  return (
    <div className="flex max-h-96 flex-col gap-2 overflow-y-auto border-b border-border p-2">
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs font-medium">{t('document.verification', 'Verification')}</span>
        <span className="text-xs text-muted-foreground">
          {t('document.verificationCoverage', 'Fixture coverage')}:{' '}
          {coverage.coveredSections.length}/{coverage.totalSections}{' '}
          {t('document.verificationSections', 'sections')} · {coverage.fixtureCount}{' '}
          {t('document.verificationFixtures', 'fixtures')}
        </span>
        <Button
          variant="plain"
          size="none"
          type="button"
          aria-label={t('document.verificationClose', 'Close verification')}
          className="ms-auto cursor-pointer"
          onClick={onClose}
        >
          <HoverAnimatedIcon icon={XIcon} className="size-4" />
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        {t(
          'document.verificationRule',
          'Every parity box flips only with a named verification: fixture, unit test, or dated manual check. Round-trip and visual diffs run from the verification script.',
        )}
      </p>
      <div className="flex flex-wrap gap-1">
        {FIXTURE_CORPUS.map((item) => (
          <span
            key={item.id}
            className="rounded border border-border px-2 py-0.5 text-xs text-muted-foreground"
          >
            §{item.section} {item.title}
          </span>
        ))}
      </div>
    </div>
  );
}
