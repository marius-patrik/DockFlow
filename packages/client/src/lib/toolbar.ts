/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (shell extraction enabling diagram components move). Import from
 * '@dockflow/lib/toolbar' in new code. The side-effect import
 * registers the app store as the lib shell host. */
import '../store/register-shell-host';

export * from '@dockflow/lib/toolbar';
