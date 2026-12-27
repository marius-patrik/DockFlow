import { useCallback, useRef, useState } from 'react';
import { BrowserIcons } from '@/components/browser/icons';
import type { BrowserBookmark, BrowserHistoryEntry } from '@/lib/browser-client';
import { displayUrl, normalizeOmniboxInput, searchUrl } from '@/lib/browser-url';
import type { OmnibarContribution, OmnibarSuggestion } from '@/lib/omnibar';

/**
 * Address/omnibox state for one browser tab, exposed as a shell omnibar
 * contribution (src/lib/omnibar.ts): the panel registers it with
 * useOmnibarContribution(panelId, contribution) and the shell renders
 * the address bar in whichever placement is configured. Suggestions
 * come from bookmarks + history; submit navigates.
 */

export interface UseBrowserAddressOptions {
  /** Current page URL (real, unproxied); 'about:newtab' for new-tab page. */
  url: string;
  searchEngine: string;
  history: BrowserHistoryEntry[];
  bookmarks: BrowserBookmark[];
  onNavigate: (url: string) => void;
  placeholder: string;
  modeLabel: string;
  privateLabel?: string;
  isPrivate?: boolean;
}

export function useBrowserAddress(options: UseBrowserAddressOptions): {
  contribution: OmnibarContribution;
  reset: () => void;
} {
  const { url, searchEngine, history, bookmarks, onNavigate, placeholder, modeLabel } = options;
  const [draft, setDraft] = useState<string | null>(null);
  const lastPageUrl = useRef(url);
  if (lastPageUrl.current !== url) {
    lastPageUrl.current = url;
    // Page navigated (link click etc.): drop any stale draft. Done via
    // state adjustment during render to avoid an extra effect cycle.
    if (draft !== null) setDraft(null);
  }

  const suggestions = useCallback(
    (query: string): OmnibarSuggestion[] => {
      const trimmed = query.trim();
      const lower = trimmed.toLowerCase();
      const results: OmnibarSuggestion[] = [];
      if (!trimmed) {
        for (const bookmark of bookmarks.slice(0, 4)) {
          results.push({
            id: `bookmark-${bookmark.id}`,
            label: bookmark.title || bookmark.url,
            description: displayUrl(bookmark.url),
            icon: BrowserIcons.bookmarked,
            value: bookmark.url,
            group: 'Bookmarks',
          });
        }
        for (const entry of history.slice(0, 6)) {
          results.push({
            id: `history-${entry.id}`,
            label: entry.title || entry.url,
            description: displayUrl(entry.url),
            icon: BrowserIcons.history,
            value: entry.url,
            group: 'History',
          });
        }
        return results;
      }
      const normalized = normalizeOmniboxInput(trimmed, searchEngine);
      if (normalized && normalized !== searchUrl(trimmed, searchEngine)) {
        results.push({
          id: 'url-direct',
          label: displayUrl(normalized),
          description: normalized,
          icon: BrowserIcons.earth,
          value: normalized,
        });
      }
      const matches = (text: string) => text.toLowerCase().includes(lower);
      for (const bookmark of bookmarks) {
        if (results.length >= 8) break;
        if (matches(bookmark.title) || matches(bookmark.url)) {
          results.push({
            id: `bookmark-${bookmark.id}`,
            label: bookmark.title || bookmark.url,
            description: displayUrl(bookmark.url),
            icon: BrowserIcons.bookmarked,
            value: bookmark.url,
            group: 'Bookmarks',
          });
        }
      }
      for (const entry of history) {
        if (results.length >= 8) break;
        if (matches(entry.title) || matches(entry.url)) {
          if (results.some((result) => result.value === entry.url)) continue;
          results.push({
            id: `history-${entry.id}`,
            label: entry.title || entry.url,
            description: displayUrl(entry.url),
            icon: BrowserIcons.history,
            value: entry.url,
            group: 'History',
          });
        }
      }
      results.push({
        id: 'search',
        label: trimmed,
        description: searchUrl(trimmed, searchEngine),
        icon: BrowserIcons.search,
        value: searchUrl(trimmed, searchEngine),
        group: 'Search',
      });
      return results;
    },
    [bookmarks, history, searchEngine],
  );

  const submit = useCallback(
    (value: string) => {
      const target = normalizeOmniboxInput(value, searchEngine);
      setDraft(null);
      if (target) onNavigate(target);
    },
    [onNavigate, searchEngine],
  );

  return {
    contribution: {
      placeholder,
      modeLabel: options.isPrivate && options.privateLabel ? options.privateLabel : modeLabel,
      icon: options.isPrivate ? BrowserIcons.privateTab : BrowserIcons.earth,
      value: draft ?? (url === 'about:newtab' ? '' : displayUrl(url)),
      onChange: setDraft,
      onSubmit: submit,
      suggestions,
      onSelectSuggestion: (suggestion) => {
        if (suggestion.value) {
          setDraft(null);
          onNavigate(suggestion.value);
        }
      },
      selectOnFocus: true,
      inputType: 'url',
      submitLabel: placeholder,
    },
    reset: () => setDraft(null),
  };
}
