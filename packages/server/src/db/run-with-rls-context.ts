import { type RlsContext, rlsContextStorage } from './rls-context';
import { validateRlsContext } from './validate-rls-context';

/**
 * Establish the ambient RLS context for `run` and everything it
 * awaits (AsyncLocalStorage: concurrent requests never see each
 * other's principal, detached work started inside inherits it).
 * The pool layer stamps it transaction-locally on every statement;
 * explicit `withWorkspace`/`withSystemActor` transactions override
 * it inside their own transaction. Validation is fail-closed and
 * happens before `run` executes.
 */
export function runWithRlsContext<T>(context: RlsContext, run: () => T): T {
  return rlsContextStorage.run(validateRlsContext(context), run);
}
