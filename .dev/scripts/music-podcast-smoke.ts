import assert from 'node:assert/strict';
import { buildOpml } from '../../packages/client/src/lib/build-opml';
import { episodeProgressState } from '../../packages/client/src/lib/episode-progress-state';
import { episodeResumeSec } from '../../packages/client/src/lib/episode-resume-sec';
import { parsePodcastFeed } from '../../packages/client/src/lib/music-podcast-parse-podcast-feed';
import { normalizeFeedUrl } from '../../packages/client/src/lib/normalize-feed-url';
import { parseItunesDuration } from '../../packages/client/src/lib/parse-itunes-duration';
import { parseOpml } from '../../packages/client/src/lib/parse-opml';
import { parsePodcastDirectoryResult } from '../../packages/client/src/lib/parse-podcast-directory-result';
import { stripHtml } from '../../packages/client/src/lib/strip-html';

assert.equal(normalizeFeedUrl('https://example.com/feed.xml'), 'https://example.com/feed.xml');
assert.equal(normalizeFeedUrl('ftp://example.com/feed'), null);
assert.equal(normalizeFeedUrl('https://user:pass@example.com/feed'), null);
assert.equal(parseItunesDuration('3723'), 3723);
assert.equal(parseItunesDuration('62:03'), 3723);
assert.equal(parseItunesDuration('1:02:03'), 3723);
assert.equal(parseItunesDuration(''), null);
assert.equal(stripHtml('<p>Hello &amp; <b>welcome</b></p><p>Next</p>'), 'Hello & welcome\n\nNext');

const rss = `<?xml version="1.0"?>
<rss version="2.0" xmlns:itunes="http://www.itunes.com/dtds/podcast-1.0.dtd" xmlns:podcast="https://podcastindex.org/namespace/1.0">
<channel>
  <title><![CDATA[Dev &amp; Design]]></title>
  <link>https://example.com/show</link>
  <language>sk</language>
  <itunes:author>Alex &amp; Co</itunes:author>
  <itunes:summary>&lt;p&gt;A show about building.&lt;/p&gt;</itunes:summary>
  <itunes:image href="https://example.com/cover.jpg"/>
  <item>
    <title>Episode Two</title>
    <guid isPermaLink="false">ep-2</guid>
    <pubDate>Wed, 24 Dec 2026 10:00:00 GMT</pubDate>
    <description>Second &lt;b&gt;episode&lt;/b&gt;</description>
    <enclosure url="https://cdn.example.com/ep2.mp3" type="audio/mpeg" length="123"/>
    <itunes:duration>1:02:03</itunes:duration>
    <itunes:episode>2</itunes:episode>
    <itunes:season>1</itunes:season>
    <podcast:chapters url="https://example.com/ep2-chapters.json"/>
    <podcast:transcript url="https://example.com/ep2.txt"/>
  </item>
  <item>
    <title>Episode One</title>
    <guid>ep-1</guid>
    <enclosure url="https://cdn.example.com/ep1.mp3" type="audio/mpeg"/>
    <itunes:duration>1800</itunes:duration>
  </item>
  <item><title>No audio</title><guid>ep-x</guid></item>
  <item>
    <title>Duplicate</title><guid>ep-2</guid>
    <enclosure url="https://cdn.example.com/dup.mp3" type="audio/mpeg"/>
  </item>
</channel></rss>`;

const feed = parsePodcastFeed(rss);
assert.ok(feed);
assert.equal(feed.title, 'Dev & Design');
assert.equal(feed.author, 'Alex & Co');
assert.equal(feed.description, 'A show about building.');
assert.equal(feed.artworkUrl, 'https://example.com/cover.jpg');
assert.equal(feed.language, 'sk');
assert.equal(feed.episodes.length, 2);
assert.equal(feed.episodes[0]?.durationSec, 3723);
assert.equal(feed.episodes[0]?.episodeNo, 2);
assert.equal(feed.episodes[0]?.chaptersUrl, 'https://example.com/ep2-chapters.json');
assert.equal(feed.episodes[0]?.transcriptUrl, 'https://example.com/ep2.txt');
assert.equal(feed.episodes[0]?.publishedAt, '2026-12-24T10:00:00.000Z');
assert.equal(parsePodcastFeed('<html><body>nope</body></html>'), null);

const atom = `<feed xmlns="http://www.w3.org/2005/Atom">
<title>Atom Show</title><link href="https://example.com/atom"/>
<entry><title>First</title><id>urn:1</id><published>2026-12-20T00:00:00Z</published>
<link rel="enclosure" href="https://cdn.example.com/a.mp3" type="audio/mpeg"/></entry></feed>`;
const atomFeed = parsePodcastFeed(atom);
assert.equal(atomFeed?.title, 'Atom Show');
assert.equal(atomFeed?.episodes[0]?.audioUrl, 'https://cdn.example.com/a.mp3');

const directory = parsePodcastDirectoryResult({
  collectionName: 'Dev & Design',
  artistName: 'Alex',
  feedUrl: 'https://example.com/feed.xml',
  artworkUrl600: 'https://example.com/600.jpg',
  primaryGenreName: 'Technology',
  trackCount: 42,
});
assert.equal(directory?.episodeCount, 42);
assert.equal(parsePodcastDirectoryResult({ collectionName: 'No feed' }), null);

const opml = buildOpml([{ title: 'A & B', feedUrl: 'https://example.com/feed.xml' }]);
assert.deepEqual(parseOpml(opml), [{ title: 'A & B', feedUrl: 'https://example.com/feed.xml' }]);
assert.equal(
  parseOpml(
    '<opml><body><outline text="Folder"><outline text="Show" xmlUrl="https://example.com/f.xml"/></outline></body></opml>',
  ).length,
  1,
);

assert.equal(episodeProgressState(0, 3600, false), 'unplayed');
assert.equal(episodeProgressState(600, 3600, false), 'in-progress');
assert.equal(episodeProgressState(3590, 3600, false), 'played');
assert.equal(episodeProgressState(100, 3600, true), 'played');
assert.equal(episodeResumeSec(600, 3600), 595);
assert.equal(episodeResumeSec(5, 3600), 0);
assert.equal(episodeResumeSec(3590, 3600), 0);

// MCP projection: podcast procedures ride the music router.
process.env.DATABASE_URL ??= 'postgres://dockflow:dockflow@127.0.0.1:5432/dockflow';
const { musicRouter } = await import('../../packages/server/src/music');
const procedures = Object.keys(
  (musicRouter as unknown as { _def: { procedures: Record<string, unknown> } })._def.procedures,
);
for (const name of [
  'podcastSubscriptions',
  'podcastSearch',
  'podcastSubscribe',
  'podcastRefresh',
  'podcastRefreshAll',
  'podcastUnsubscribe',
  'podcastEpisodes',
  'podcastUpdateProgress',
  'podcastMarkPlayed',
  'podcastBookmarks',
  'podcastAddBookmark',
  'podcastDeleteBookmark',
  'podcastExportOpml',
  'podcastImportOpml',
]) {
  assert.ok(procedures.includes(name), `missing music.${name}`);
}

console.log('music-podcast-smoke: all ok');
