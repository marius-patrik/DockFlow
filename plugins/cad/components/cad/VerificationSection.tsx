import { Button } from '@dockflow/lib/components/ui/button';
import { useMutation } from '@tanstack/react-query';
import { CircleCheck, CircleX, FlaskConical } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { CAD_FIXTURES, CAD_HARNESSES } from '../../functions/verification';
import { getCadHost } from '../cad-host/get-cad-host';

/**
 * Verification sidebar section (Fusion parity §20): runs the named
 * harness suite server-side (fixture corpus, mass properties, STEP
 * round-trip, feature matrix, assembly, sheet-metal, simulation,
 * CAM, drawing, sketch solver) and lists every check with its
 * expected vs actual values and stated tolerance. Pass/fail is icon
 * + text, never colour alone (§18). The same report is available to
 * agents as the `dockflow_cad_verificationRun` MCP tool.
 */
export function VerificationSection({ onNotice }: { onNotice: (message: string | null) => void }) {
  const { t } = useTranslation();
  const trpc = getCadHost().useCadApi();
  const run = useMutation(trpc.cad.verificationRun.mutationOptions());
  const report = run.data;

  return (
    <div>
      <div className="mb-1 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
        <FlaskConical className="size-3.5" aria-hidden />
        {t('cadVerify.title')}
      </div>
      <p className="mb-2 text-xs text-muted-foreground">{t('cadVerify.hint')}</p>
      <Button
        type="button"
        size="sm"
        disabled={run.isPending}
        onClick={() => {
          onNotice(null);
          run.mutate(
            {},
            {
              onError: (error) =>
                onNotice(error instanceof Error ? error.message : t('cadVerify.failed')),
            },
          );
        }}
      >
        {run.isPending ? t('cadVerify.running') : t('cadVerify.run')}
      </Button>
      {report && (
        <div className="mt-2 space-y-2">
          <p className="text-xs font-medium" role="status">
            {t('cadVerify.summary', {
              passed: report.summary.passed,
              total: report.summary.total,
            })}{' '}
            · {report.summary.kernelAvailable ? t('cadVerify.kernelOn') : t('cadVerify.kernelOff')}
          </p>
          {CAD_HARNESSES.map((harness) => {
            const checks = report.checks.filter((check) => check.harness === harness.id);
            if (checks.length === 0) return null;
            return (
              <div key={harness.id}>
                <div className="text-xs font-medium text-muted-foreground">{harness.label}</div>
                <ul className="space-y-1">
                  {checks.map((check) => (
                    <li key={check.id} className="flex items-start gap-1.5 text-xs">
                      {check.pass ? (
                        <CircleCheck className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      ) : (
                        <CircleX className="mt-0.5 size-3.5 shrink-0" aria-hidden />
                      )}
                      <span>
                        <span className="font-medium">
                          {check.pass ? t('cadVerify.pass') : t('cadVerify.fail')}
                        </span>{' '}
                        {check.label}
                        <span className="block text-muted-foreground">
                          {t('cadVerify.expected')} {String(check.expected)} ·{' '}
                          {t('cadVerify.actual')} {String(check.actual)} · {check.tolerance}
                        </span>
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            );
          })}
        </div>
      )}
      <div className="mt-3">
        <div className="mb-1 text-xs font-medium text-muted-foreground">
          {t('cadVerify.fixtures')}
        </div>
        <ul className="space-y-1 text-xs text-muted-foreground">
          {CAD_FIXTURES.map((fixture) => (
            <li key={fixture.id}>
              {fixture.name} — {Math.round(fixture.reference.volume)} mm³, ±{fixture.relTol * 100}%
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
