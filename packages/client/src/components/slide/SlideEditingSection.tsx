import {
  type AutoCorrectOptions,
  DEFAULT_AUTOCORRECT,
  type SlideTextMatch,
} from '@/lib/slide-editing';
import type { Slide, SlideDeck } from '@/lib/slide-model';

export interface SlideEditingPrefs extends AutoCorrectOptions {
  spellcheck: boolean;
  autoFormat: boolean;
}

export const DEFAULT_EDITING_PREFS: SlideEditingPrefs = {
  ...DEFAULT_AUTOCORRECT,
  spellcheck: true,
  autoFormat: true,
};

export const PREFS_KEY = 'dockflow-slide-editing-prefs';

export const inputClass = 'w-full rounded-md border bg-transparent px-2 py-1 text-sm';

export const buttonClass =
  'inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 text-xs font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50';

export interface SlideEditingSectionProps {
  deck: SlideDeck;
  slide: Slide;
  prefs: SlideEditingPrefs;
  onPrefs: (prefs: SlideEditingPrefs) => void;
  findQuery: string;
  onFindQuery: (query: string) => void;
  onJumpToMatch: (match: SlideTextMatch) => void;
  onReplaceDeck: (deck: SlideDeck) => void;
  onSelectShapes: (ids: string[]) => void;
  historyLabels: { past: string[]; future: string[] };
  onHistoryJump: (steps: number) => void;
  repeatLabel: string;
  onRepeat: () => void;
}
