import { Alert, AlertDescription, AlertTitle } from '@dockflow/lib/components/ui/alert';
import { CircleAlert } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import type { GatewayModels } from './agent-view';

export function GatewayAlert({ gateway }: { gateway: GatewayModels | undefined }) {
  const { t } = useTranslation();
  if (!gateway) return null;
  if (gateway.gateway === 'down') {
    return (
      <Alert variant="destructive">
        <CircleAlert />
        <AlertTitle>{t('gatewayDown')}</AlertTitle>
        <AlertDescription>
          The LiteLLM gateway did not answer. Check that the gateway service is running
          (dockflow-litellm), that a provider API key is set in the server .env, and that
          LITELLM_BASE_URL points at the gateway. Assistant and agent conversations still work from
          the sidebar.
        </AlertDescription>
      </Alert>
    );
  }
  if (gateway.models.length === 0) {
    return (
      <Alert>
        <CircleAlert />
        <AlertTitle>No models configured</AlertTitle>
        <AlertDescription>
          The gateway is up but lists no models. Add a model (and its provider API key in the server
          .env) to the LiteLLM gateway config, or type a model name in the picker below. Assistant
          and agent conversations still work from the sidebar.
        </AlertDescription>
      </Alert>
    );
  }
  return null;
}
