/** Strangler shim: canonical implementation lives in @dockflow/lib
 * (code/Problems tranche closure). Import from
 * '@dockflow/lib/use-app-search-input' in new code. The side-effect
 * import registers the app store as the lib shell host. */
import '../store/register-shell-host';

export * from '@dockflow/lib/use-app-search-input';
