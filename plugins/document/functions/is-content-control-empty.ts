import type { ContentControl } from './content-controls';

export function isContentControlEmpty(control: ContentControl): boolean {
  switch (control.kind) {
    case 'checkbox':
      return false;
    case 'picture':
      return !control.pictureSrc;
    case 'repeating-section':
      return control.items.every((item) => !item.trim());
    case 'group':
      return control.children.every(isContentControlEmpty);
    default:
      return !control.value.trim();
  }
}
