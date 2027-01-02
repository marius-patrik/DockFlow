import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { passkeySignInDiagnostic } from '@/lib/auth-form/passkey-sign-in-diagnostic';
import { passkeySupport } from '@/lib/auth-form/passkey-support';
import { ignoreCaughtError } from '@/lib/caught-error/ignore-caught-error';
import { useTRPC } from '@/lib/trpc';

/** Passkey UI shows only when the server has an RP config covering
 * this origin and the browser supports it (.agents/requirements/passkeys.md). */
export function usePasskeyEnabled() {
  const trpc = useTRPC();
  const { data: configured } = useQuery(trpc.authProviders.queryOptions());
  const [conditionalUi, setConditionalUi] = useState(false);
  useEffect(() => {
    let live = true;
    void (async () => {
      const available =
        typeof PublicKeyCredential !== 'undefined' &&
        typeof PublicKeyCredential.isConditionalMediationAvailable === 'function'
          ? await PublicKeyCredential.isConditionalMediationAvailable().catch((error) => {
              ignoreCaughtError(
                'check conditional passkey mediation',
                error,
                'a refused or unsupported check reads as unavailable',
              );
              return false;
            })
          : false;
      if (live) setConditionalUi(available);
    })();
    return () => {
      live = false;
    };
  }, []);
  const isSecureContext = typeof window !== 'undefined' && window.isSecureContext;
  const hasPublicKeyCredential = typeof PublicKeyCredential !== 'undefined';
  const support = passkeySupport({
    isSecureContext,
    hasPublicKeyCredential,
    conditionalMediationAvailable: conditionalUi,
  });
  const originMatches =
    typeof window !== 'undefined' &&
    (configured?.passkeyOrigins ?? []).includes(window.location.origin);
  return {
    enabled: Boolean(configured?.passkey) && originMatches && support.supported,
    conditionalUi: support.conditionalUi,
    // Why the button is absent when the server has passkeys but this
    // page cannot run the ceremony (PLAN row 63); null when enabled
    // or when the server has no passkeys at all.
    diagnostic: passkeySignInDiagnostic({
      configLoaded: configured !== undefined,
      serverConfigured: Boolean(configured?.passkey),
      ceremonyOrigins: configured?.passkeyOrigins ?? [],
      currentOrigin: typeof window !== 'undefined' ? window.location.origin : '',
      isSecureContext,
      hasPublicKeyCredential,
    }),
  };
}
