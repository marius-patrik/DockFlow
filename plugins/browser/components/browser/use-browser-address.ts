import type { OmnibarContribution, OmnibarSuggestion } from '@dockflow/lib/omnibar';
import { BrowserIcons } from '@dockflow/plugin-browser/components/browser/icons';
import type {
  BrowserBookmark,
  BrowserHistoryEntry,
} from '@dockflow/plugin-browser/functions/browser-client';
import {
  displayUrl,
  normalizeOmniboxInput,
  searchUrl,
  siteIdentity,
} from '@dockflow/plugin-browser/functions/browser-url';
import { useCallback, useRef, useState } from 'react';

/**
 * Address/omnibox state for one browser tab, exposed as a shell omnibar
 * contribution (packages/client/src/lib/omnibar.ts): the panel registers it with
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
  /** Localised identity + suggestion labels (lock state, search vs URL). */
  labels?: {
    identity: Record<string, string>;
    openUrl: string;
    searchFor: string;
    bookmarks: string;
    history: string;
    search: string;
  };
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
            group: options.labels?.bookmarks ?? 'Bookmarks',
          });
        }
        for (const entry of history.slice(0, 6)) {
          results.push({
            id: `history-${entry.id}`,
            label: entry.title || entry.url,
            description: displayUrl(entry.url),
            icon: BrowserIcons.history,
            value: entry.url,
            group: options.labels?.history ?? 'History',
          });
        }
        return results;
      }
      const normalized = normalizeOmniboxInput(trimmed, searchEngine);
      if (normalized && normalized !== searchUrl(trimmed, searchEngine)) {
        results.push({
          id: 'url-direct',
          label: displayUrl(normalized),
          description: `${options.labels?.openUrl ?? 'Open'} · ${normalized}`,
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
            group: options.labels?.bookmarks ?? 'Bookmarks',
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
            group: options.labels?.history ?? 'History',
          });
        }
      }
      results.push({
        id: 'search',
        label: `${options.labels?.searchFor ?? 'Search for'} “${trimmed}”`,
        description: searchUrl(trimmed, searchEngine),
        icon: BrowserIcons.search,
        value: searchUrl(trimmed, searchEngine),
        group: options.labels?.search ?? 'Search',
      });
      return results;
    },
    [bookmarks, history, searchEngine, options.labels],
  );

  const submit = useCallback(
    (value: string) => {
      const target = normalizeOmniboxInput(value, searchEngine);
      setDraft(null);
      if (target) onNavigate(target);
    },
    [onNavigate, searchEngine],
  );

  const identity = siteIdentity(url);
  const identityLabel = options.labels?.identity[identity.kind];
  return {
    contribution: {
      placeholder,
      modeLabel:
        options.isPrivate && options.privateLabel
          ? `${options.privateLabel}${identity.host ? ` · ${identity.host}` : ''}`
          : identity.host && identityLabel
            ? `${modeLabel} · ${identity.host} · ${identityLabel}`
            : modeLabel,
      icon: options.isPrivate
        ? BrowserIcons.privateTab
        : identity.kind === 'secure'
          ? BrowserIcons.lock
          : identity.kind === 'insecure'
            ? BrowserIcons.clear
            : BrowserIcons.earth,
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
