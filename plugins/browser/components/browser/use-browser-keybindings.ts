import { useKeyCommand } from '@dockflow/lib/keybindings';
import type { TFunction } from 'i18next';
import type { Dispatch, SetStateAction } from 'react';

interface BrowserKeybindingsOptions {
  applyZoom: (factor: number) => void;
  goBack: () => void;
  goForward: () => void;
  openNewTab: (privateTab?: boolean) => void;
  reload: () => void;
  setFindOpen: Dispatch<SetStateAction<boolean>>;
  t: TFunction;
  toggleBookmark: () => Promise<void>;
  zoomStep: (direction: 1 | -1) => void;
}

/** Rebindable browser commands (new tab, reload, find, zoom, …). */
export function useBrowserKeybindings(options: BrowserKeybindingsOptions) {
  const {
    applyZoom,
    goBack,
    goForward,
    openNewTab,
    reload,
    setFindOpen,
    t,
    toggleBookmark,
    zoomStep,
  } = options;
  useKeyCommand({
    id: 'browser.new-tab',
    label: t('browser.newTab'),
    category: t('browser.title'),
    defaultBinding: 'mod+t',
    handler: () => openNewTab(false),
  });
  useKeyCommand({
    id: 'browser.new-private-tab',
    label: t('browser.privateTab'),
    category: t('browser.title'),
    defaultBinding: 'mod+shift+p',
    handler: () => openNewTab(true),
  });
  useKeyCommand({
    id: 'browser.reload',
    label: t('browser.reload'),
    category: t('browser.title'),
    defaultBinding: 'mod+r',
    handler: reload,
  });
  useKeyCommand({
    id: 'browser.back',
    label: t('browser.back'),
    category: t('browser.title'),
    defaultBinding: 'alt+arrowleft',
    handler: goBack,
  });
  useKeyCommand({
    id: 'browser.forward',
    label: t('browser.forward'),
    category: t('browser.title'),
    defaultBinding: 'alt+arrowright',
    handler: goForward,
  });
  useKeyCommand({
    id: 'browser.find',
    label: t('browser.find'),
    category: t('browser.title'),
    defaultBinding: 'mod+f',
    handler: () => setFindOpen(true),
  });
  useKeyCommand({
    id: 'browser.bookmark',
    label: t('browser.bookmark'),
    category: t('browser.title'),
    defaultBinding: 'mod+d',
    handler: () => void toggleBookmark(),
  });
  useKeyCommand({
    id: 'browser.zoom-in',
    label: t('browser.zoomIn'),
    category: t('browser.title'),
    defaultBinding: 'mod+=',
    handler: () => zoomStep(1),
  });
  useKeyCommand({
    id: 'browser.zoom-out',
    label: t('browser.zoomOut'),
    category: t('browser.title'),
    defaultBinding: 'mod+-',
    handler: () => zoomStep(-1),
  });
  useKeyCommand({
    id: 'browser.zoom-reset',
    label: t('browser.zoomReset'),
    category: t('browser.title'),
    defaultBinding: 'mod+0',
    handler: () => applyZoom(1),
  });
}
