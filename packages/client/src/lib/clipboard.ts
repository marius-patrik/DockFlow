/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (diagram components/panel tranche closure). Import from
 * '@dockflow/lib/clipboard' in new code. */
import '../store/register-shell-host';

export * from '@dockflow/lib/clipboard';
