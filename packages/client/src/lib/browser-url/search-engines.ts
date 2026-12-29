export const SEARCH_ENGINES: Record<string, { label: string; template: string }> = {
  duckduckgo: { label: 'DuckDuckGo', template: 'https://duckduckgo.com/?q=%s' },
  google: { label: 'Google', template: 'https://www.google.com/search?q=%s' },
  bing: { label: 'Bing', template: 'https://www.bing.com/search?q=%s' },
  brave: { label: 'Brave', template: 'https://search.brave.com/search?q=%s' },
  startpage: { label: 'Startpage', template: 'https://www.startpage.com/sp/search?query=%s' },
  ecosia: { label: 'Ecosia', template: 'https://www.ecosia.org/search?q=%s' },
};
