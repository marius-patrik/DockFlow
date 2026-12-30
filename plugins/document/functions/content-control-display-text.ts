import type { ContentControl } from './content-controls';
import { BUILDING_BLOCKS } from './insert-text';

/** Display text for a control; the placeholder is never content. */
export function contentControlDisplayText(control: ContentControl): string {
  switch (control.kind) {
    case 'checkbox':
      return control.checked ? '☑' : '☐';
    case 'picture':
      return control.pictureAlt || (control.pictureSrc ? '[picture]' : '');
    case 'repeating-section':
      return control.items.filter((item) => item.trim()).join('\n');
    case 'group':
      return control.children.map(contentControlDisplayText).filter(Boolean).join(' ');
    case 'building-block-gallery': {
      const block = BUILDING_BLOCKS.find((entry) => entry.id === control.value);
      if (block) return block.content;
      return control.options.find((option) => option.value === control.value)?.label ?? '';
    }
    case 'combo-box':
    case 'drop-down-list':
      return (
        control.options.find((option) => option.value === control.value)?.label ?? control.value
      );
    default:
      return control.value;
  }
}
