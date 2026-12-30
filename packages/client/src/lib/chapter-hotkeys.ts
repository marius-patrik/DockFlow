import type { ChapterHotkey } from './video-chapters';

/** Dedicated chapter bindings (rebindable in the keybinding registry). */
export function chapterHotkeys(): ChapterHotkey[] {
  return [
    {
      action: 'next-chapter',
      label: 'Next chapter',
      defaultBinding: 'Alt+Right',
      rebindable: true,
    },
    {
      action: 'previous-chapter',
      label: 'Previous chapter',
      defaultBinding: 'Alt+Left',
      rebindable: true,
    },
    {
      action: 'first-chapter',
      label: 'First chapter',
      defaultBinding: 'Alt+Home',
      rebindable: true,
    },
    { action: 'last-chapter', label: 'Last chapter', defaultBinding: 'Alt+End', rebindable: true },
    { action: 'chapter-menu', label: 'Chapter menu', defaultBinding: 'Alt+C', rebindable: true },
  ];
}
