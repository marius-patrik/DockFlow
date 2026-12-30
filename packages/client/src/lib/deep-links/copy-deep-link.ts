import { buildDockflowLink } from './build-dockflow-link';
import { buildHttpsDockflowLink } from './build-https-dockflow-link';

/**
 * Copy-link affordance core (PLAN row 23, plan custom-links.md): build
 * a link for an action in either spelling — HTTPS against the current
 * origin (shareable in chat/docs) or the hostless `dockflow://`
 * scheme — and copy it through the shared clipboard writer (async
 * clipboard with the selection fallback, history + denied toast).
 * Secret prefixes and malformed paths refuse in the builders, before
 * anything reaches the clipboard.
 */
export type DeepLinkForm = 'https' | 'scheme';

export interface DeepLinkForms {
  https: string;
  scheme: string;
}

export function buildDeepLinkForms(
  origin: string,
  path: string,
  input: Record<string, unknown> = {},
): DeepLinkForms {
  return {
    https: buildHttpsDockflowLink(origin, path, input),
    scheme: buildDockflowLink(path, input),
  };
}

export async function copyDeepLink(
  path: string,
  input: Record<string, unknown> = {},
  options: {
    form?: DeepLinkForm;
    origin?: string;
    source?: string;
    write?: (text: string, source: string) => Promise<boolean>;
  } = {},
): Promise<string> {
  const forms = buildDeepLinkForms(options.origin ?? window.location.origin, path, input);
  const link = forms[options.form ?? 'https'];
  // Lazy: the clipboard writer chain pulls the toast/settings shell;
  // keeping it out of this module's static graph keeps the link
  // builders pure and unit-testable.
  const write =
    options.write ??
    (async (text: string, source: string) => {
      const { writeClipboardText } = await import('@/lib/clipboard/write-clipboard-text');
      return writeClipboardText(text, { source });
    });
  await write(link, options.source ?? 'Deep link');
  return link;
}
