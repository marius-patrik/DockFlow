import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { Image } from '@tiptap/extension-image';
import { normalizePictureFormat } from '../../functions/normalize-picture-format';
import { pictureCssStyle } from '../../functions/picture-css-style';
import type { PictureFormat } from '../../functions/picture-format';
import { arrangeAttribute, withArrangeStyle } from './arrange-attribute';

/**
 * Image node with Word picture formatting (parity §3 Illustrations):
 * the `pictureFormat` attribute carries size/crop/corrections/border/
 * alt-text state; rendering derives from the pure engine so editor and
 * HTML export agree. Contract: .agents/requirements/document-insert-pictures.md.
 */
export const PictureImage = Image.extend({
  addAttributes() {
    return {
      ...this.parent?.(),
      ...arrangeAttribute(),
      pictureFormat: {
        default: null,
        parseHTML: (element: HTMLElement) => {
          const raw = element.getAttribute('data-picture-format');
          if (!raw) return null;
          try {
            return normalizePictureFormat(JSON.parse(raw));
          } catch (error) {
            ignoreCaughtError(
              'parse document picture format attribute',
              error,
              'a malformed picture-format attribute reads as no format',
            );
            return null;
          }
        },
        renderHTML: (attributes: Record<string, unknown>) => {
          const format = attributes.pictureFormat as PictureFormat | null;
          if (!format) return {};
          const normalized = normalizePictureFormat(format);
          return {
            'data-picture-format': JSON.stringify(normalized),
            style: withArrangeStyle(pictureCssStyle(normalized), attributes.arrange) || undefined,
            alt: normalized.decorative ? '' : normalized.altText || attributes.alt,
            role: normalized.decorative ? 'presentation' : undefined,
          };
        },
      },
    };
  },
});
