import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import {
  EMAIL_RE,
  type LinkKind,
  type LinkVerdict,
} from '@dockflow/lib/slide/slide-illustrations/part-02';

export function normaliseLink(kind: LinkKind, target: string): LinkVerdict {
  const value = target.trim();
  switch (kind) {
    case 'none':
      return { ok: false, href: '', reason: 'No link set.' };
    case 'web': {
      if (!value) return { ok: false, href: '', reason: 'Enter a web address.' };
      const href = /^[a-z][a-z0-9+.-]*:/i.test(value) ? value : `https://${value}`;
      if (!/^https?:\/\//i.test(href))
        return { ok: false, href: '', reason: 'Only http(s) web links are followed.' };
      try {
        new URL(href);
      } catch (error) {
        ignoreCaughtError(
          'validate slide link url',
          error,
          'an unparseable address is reported to the user as the link verdict',
        );
        return { ok: false, href: '', reason: 'That web address does not parse.' };
      }
      return { ok: true, href, reason: '' };
    }
    case 'email': {
      const address = value.replace(/^mailto:/i, '');
      return EMAIL_RE.test(address)
        ? { ok: true, href: `mailto:${address}`, reason: '' }
        : { ok: false, href: '', reason: 'Enter a valid email address.' };
    }
    case 'file':
      return value
        ? {
            ok: true,
            href: '',
            reason: 'File links open through the host file route, never silently.',
          }
        : { ok: false, href: '', reason: 'Enter a file path.' };
    case 'newDocument':
      return value
        ? { ok: true, href: '', reason: 'Creates a new presentation with this name on follow.' }
        : { ok: false, href: '', reason: 'Enter a document name.' };
    case 'zoomSummary':
      return { ok: true, href: '', reason: '' };
    default:
      return value
        ? { ok: true, href: '', reason: '' }
        : { ok: false, href: '', reason: 'Choose a target in this presentation.' };
  }
}
