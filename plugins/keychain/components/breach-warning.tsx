import { Button } from '@dockflow/lib/components/ui/button';
import { breachWarningVerdict } from '@dockflow/plugin-keychain/functions/keychain-guidance/breach-warning';
import { shouldCheckBreach } from '@dockflow/plugin-keychain/functions/keychain-guidance/should-check-breach';
import { ShieldAlert, ShieldCheck } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Breach warning inside the item editor (TODO row 65): debounced check of
 * the password being typed/created, actionable via the generator. Only the
 * HIBP hash prefix leaves the device (see hibpRangeForPassword).
 */
export function BreachWarning({
  password,
  onCheck,
  onGenerate,
}: {
  password: string;
  onCheck: (password: string) => Promise<number>;
  onGenerate: () => void;
}) {
  const { t } = useTranslation();
  const [result, setResult] = useState<{ password: string; count: number } | null>(null);
  const checkRef = useRef(onCheck);
  checkRef.current = onCheck;

  useEffect(() => {
    if (!shouldCheckBreach(password)) return;
    let cancelled = false;
    const timer = setTimeout(() => {
      checkRef
        .current(password)
        .then((count) => {
          if (!cancelled) setResult({ password, count });
        })
        .catch(() => {
          // A breach service that's down never blocks saving.
          if (!cancelled) setResult(null);
        });
    }, 700);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [password]);

  const verdict = breachWarningVerdict(password, result);
  if (verdict.state === 'idle') return null;
  if (verdict.state === 'checking') {
    return (
      <p className="text-xs text-muted-foreground" role="status">
        {t('keychain.hibp.checking', { defaultValue: 'Checking breaches…' })}
      </p>
    );
  }
  if (verdict.state === 'clean') {
    return (
      <p className="flex items-center gap-1.5 text-xs text-muted-foreground" role="status">
        <ShieldCheck className="size-3.5" />
        {t('keychain.hibp.notBreached', { defaultValue: 'Not in breaches' })}
      </p>
    );
  }
  return (
    <div
      className="flex flex-wrap items-center gap-2 rounded-md border border-destructive/40 bg-destructive/10 p-2.5"
      role="alert"
    >
      <ShieldAlert className="size-4 shrink-0 text-destructive" />
      <p className="min-w-0 flex-1 text-xs text-destructive">
        {t('keychain.hibp.warning', {
          defaultValue:
            'This password appears in breaches {{count}}× — generate a unique one instead.',
          count: verdict.count,
        })}
      </p>
      <Button size="sm" variant="outline" className="h-7" onClick={onGenerate}>
        {t('keychain.generator.generate', { defaultValue: 'Generate' })}
      </Button>
    </div>
  );
}
