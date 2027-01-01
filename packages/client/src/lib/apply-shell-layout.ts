/** Strangler shim: canonical implementation lives in
 * @dockflow/lib/apply-shell-layout. This must stay a re-export, never
 * a copy: each copy held its own persist debounce timer, so a layout
 * edit through one copy and a profile/settings apply through the
 * other could persist a stale captured config over the live layout
 * (layout changing on its own). */
import '../store/register-shell-host';

export { applyShellLayout } from '@dockflow/lib/apply-shell-layout';
