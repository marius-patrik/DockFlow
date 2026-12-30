import type { ComponentType } from 'react';
import type { BrowserIcon } from './icons';

/** Adapt a wrapped animated icon to the toolbar contribution icon shape. */
export function toolbarIcon(Icon: BrowserIcon): ComponentType<{ className?: string }> {
  return function ToolbarAnimatedIcon({ className }: { className?: string }) {
    return <Icon className="size-4" {...(className !== undefined ? { className } : {})} />;
  };
}
