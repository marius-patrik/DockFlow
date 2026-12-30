import { useCallback, useEffect, useRef, useState } from 'react';
import { readFormRecovery } from '@/lib/form-recovery/read-form-recovery';
import { writeFormRecovery } from '@/lib/form-recovery/write-form-recovery';

const WRITE_DEBOUNCE_MS = 300;

/**
 * Form-input recovery (§12): typed fields persist account-scoped on
 * this device, so reload/crash/accidental close restores them with
 * a notice instead of losing the input. `restore` runs once on
 * mount with the recovered fields; edits write debounced with a
 * pagehide flush; `clear` (successful submit, explicit discard)
 * writes through immediately so submitted text never resurrects.
 * Secret-named fields are dropped by the store, never persisted.
 */
export function useFormRecovery(
  formId: string,
  fields: Record<string, string>,
  restore: (recovered: Record<string, string>) => void,
): { restored: boolean; clear: () => void } {
  const [restored, setRestored] = useState(false);
  const restoreRef = useRef(restore);
  restoreRef.current = restore;
  const fieldsRef = useRef(fields);
  fieldsRef.current = fields;
  const formIdRef = useRef(formId);
  formIdRef.current = formId;
  const hydratedRef = useRef(false);
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Restore once per form id, before any write can overwrite it.
  useEffect(() => {
    hydratedRef.current = false;
    const recovered = readFormRecovery(formId);
    if (Object.keys(recovered).length > 0) {
      restoreRef.current(recovered);
      setRestored(true);
    }
    hydratedRef.current = true;
  }, [formId]);

  const flush = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    if (hydratedRef.current) writeFormRecovery(formIdRef.current, fieldsRef.current);
  }, []);

  const fieldsKey = JSON.stringify(fields);
  useEffect(() => {
    if (!hydratedRef.current) return;
    if (timerRef.current !== null) clearTimeout(timerRef.current);
    timerRef.current = setTimeout(() => {
      if (JSON.stringify(fieldsRef.current) === fieldsKey) flush();
    }, WRITE_DEBOUNCE_MS);
    return () => {
      if (timerRef.current !== null) clearTimeout(timerRef.current);
    };
  }, [fieldsKey, flush]);

  useEffect(() => {
    const onPageHide = () => flush();
    window.addEventListener('pagehide', onPageHide);
    return () => {
      window.removeEventListener('pagehide', onPageHide);
      flush();
    };
  }, [flush]);

  const clear = useCallback(() => {
    if (timerRef.current !== null) {
      clearTimeout(timerRef.current);
      timerRef.current = null;
    }
    setRestored(false);
    writeFormRecovery(formIdRef.current, {});
  }, []);

  return { restored, clear };
}
