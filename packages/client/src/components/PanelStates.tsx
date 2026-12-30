import { CircleAlert } from 'lucide-react';
import { Component, type ReactNode } from 'react';
import { Alert, AlertDescription, AlertTitle } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import i18n from '@/i18n';
import { ErrorDetails } from './PanelStates-error-details';

/**
 * One panel crashing must not take the whole app down. `compact` is for
 * shell chrome (dock/activity bar): a small retry affordance instead of
 * the full panel alert, so a crashed dock cannot blow up shell layout.
 */
export class PanelErrorBoundary extends Component<
  { children?: ReactNode; label?: string | undefined; compact?: boolean | undefined },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    console.error('Panel crashed', error);
  }

  render() {
    if (this.state.error) {
      const title = i18n.t('panelState.crashedTitle', {
        label: this.props.label ?? 'Panel',
        defaultValue: '{{label}} crashed',
      });
      if (this.props.compact) {
        return (
          <div data-panel-state className="flex shrink-0 items-center gap-2 p-1">
            <span className="text-sm">{title}</span>
            <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
              {i18n.t('panelState.retryPanel', { defaultValue: 'Retry panel' })}
            </Button>
          </div>
        );
      }
      return (
        <div data-panel-state className="flex h-full flex-col items-start gap-3 p-4">
          <Alert variant="destructive">
            <CircleAlert />
            <AlertTitle>{title}</AlertTitle>
            <AlertDescription>
              {i18n.t('panelState.crashedBody', {
                defaultValue:
                  'The rest of Dockflow is unaffected. Retry this panel, or copy the report.',
              })}
            </AlertDescription>
            <ErrorDetails title={title} message={this.state.error.message} />
          </Alert>
          <Button size="sm" variant="outline" onClick={() => this.setState({ error: null })}>
            {i18n.t('panelState.retryPanel', { defaultValue: 'Retry panel' })}
          </Button>
        </div>
      );
    }
    return this.props.children;
  }
}
export { PanelError } from './panel-error';
export { PanelEmpty } from './panel-empty.';
export { PanelLoading } from './panel-loading.';
export { SignInRequired } from './sign-in-required.';
