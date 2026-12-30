import { describe, expect, test } from 'bun:test';
import { parseSiteZoom } from '../../../plugins/browser/functions/browser-zoom/parse-site-zoom';
import { recordSiteZoom } from '../../../plugins/browser/functions/browser-zoom/record-site-zoom';
import { resolveSiteZoom } from '../../../plugins/browser/functions/browser-zoom/resolve-site-zoom';
import { siteOrigin } from '../../../plugins/browser/functions/browser-zoom/site-origin';

describe('per-site browser zoom', () => {
  test('origin is scheme + host + port, web pages only', () => {
    expect(siteOrigin('https://example.com/a?b=1')).toBe('https://example.com');
    expect(siteOrigin('http://localhost:3000/x')).toBe('http://localhost:3000');
    expect(siteOrigin('about:newtab')).toBeNull();
    expect(siteOrigin('not a url')).toBeNull();
  });

  test('remembered site zoom wins, other sites keep the default', () => {
    const map = recordSiteZoom({}, 'https://example.com/page', 1.5, 1);
    expect(resolveSiteZoom(map, 'https://example.com/other', 1)).toBe(1.5);
    expect(resolveSiteZoom(map, 'https://other.example/', 1)).toBe(1);
    expect(resolveSiteZoom(map, 'about:newtab', 1.25)).toBe(1.25);
  });

  test('returning to the default forgets the site', () => {
    const map = recordSiteZoom({}, 'https://example.com/', 2, 1);
    const cleared = recordSiteZoom(map, 'https://example.com/', 1, 1);
    expect(resolveSiteZoom(cleared, 'https://example.com/', 1.1)).toBe(1.1);
  });

  test('stored map parses defensively, keeping sane entries', () => {
    expect(parseSiteZoom(null)).toEqual({});
    expect(parseSiteZoom('{broken')).toEqual({});
    expect(parseSiteZoom('{"https://a.example":1.5,"https://b.example":99,"x":"big"}')).toEqual({
      'https://a.example': 1.5,
    });
  });
});
