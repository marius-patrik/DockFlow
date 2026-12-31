import type { SamlState } from '@dockflow/lib/github-org-settings';

/**
 * Summarise the GraphQL samlIdentityProvider + externalIdentities
 * payload. GitHub exposes no SAML write API for user tokens, so this
 * is display state only — stated in the UI, never faked as editable.
 */
export function summariseSamlState(input: {
  provider: {
    ssoUrl?: string | null;
    issuer?: string | null;
    digestMethod?: string | null;
    signatureMethod?: string | null;
  } | null;
  externalIdentities: number;
}): SamlState {
  const provider = input.provider;
  const configured = Boolean(provider?.ssoUrl);
  return {
    configured,
    ssoUrl: provider?.ssoUrl ?? '',
    issuer: provider?.issuer ?? '',
    digestMethod: provider?.digestMethod ?? '',
    signatureMethod: provider?.signatureMethod ?? '',
    externalIdentities: Math.max(0, input.externalIdentities),
    summary: configured
      ? `SAML SSO is configured (${input.externalIdentities} linked external ${
          input.externalIdentities === 1 ? 'identity' : 'identities'
        }).`
      : 'SAML SSO is not configured for this organisation.',
  };
}
