import { isValidElement, type ReactNode } from 'react';
import type { OmnibarSuggestion } from '@/lib/omnibar';

export function SuggestionIcon({ icon }: { icon: OmnibarSuggestion['icon'] }) {
  if (!icon) return null;
  if (isValidElement(icon)) {
    return <span className="flex shrink-0 items-center">{icon as ReactNode}</span>;
  }
  const Icon = icon as React.ComponentType<{ size?: number; className?: string }>;
  return <Icon className="size-3.5 shrink-0 text-muted-foreground" />;
}
