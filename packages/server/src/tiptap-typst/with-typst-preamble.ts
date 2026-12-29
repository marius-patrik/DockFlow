import type { PageSetup } from '@dockflow/client/lib/document-types';
import { typstPreamble } from './typst-preamble';

/** Full compilable source: preamble + body (body may already carry one). */
export function withTypstPreamble(body: string, setup: PageSetup): string {
  if (/^\s*#set page\(/m.test(body)) return body;
  return `${typstPreamble(setup)}\n${body}`;
}
