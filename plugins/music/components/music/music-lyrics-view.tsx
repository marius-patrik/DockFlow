import { alignLyricsTranslation } from '@dockflow/lib/align-lyrics-translation';
import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Input } from '@dockflow/lib/components/ui/input';
import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { karaokeProgress } from '@dockflow/lib/karaoke-progress';
import { lyricsAvailability } from '@dockflow/lib/lyrics-availability';
import { parseEnhancedLyrics } from '@dockflow/lib/parse-enhanced-lyrics';
import { planLyricsSave } from '@dockflow/lib/plan-lyrics-save';
import { romaniseLyrics } from '@dockflow/lib/romanise-lyrics';
import { shareLyricSnippet } from '@dockflow/lib/share-lyric-snippet';
import { MicVocal } from 'lucide-react';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Lyrics depth (slice 40): enhanced/word-synced parsing with
 * karaoke preview, translation side-by-side, romanisation toggle,
 * snippet sharing and tag/sidecar save planning.
 */
export function MusicLyricsView() {
  const { t } = useTranslation();
  const [text, setText] = useState('');
  const [translation, setTranslation] = useState('');
  const [positionMs, setPositionMs] = useState(0);
  const [romanised, setRomanised] = useState(false);
  const [target, setTarget] = useState<'sidecar' | 'embedded'>('sidecar');
  const [trackFileName, setTrackFileName] = useState('');
  const [status, setStatus] = useState('');

  const parsed = useMemo(() => parseEnhancedLyrics(text), [text]);
  const aligned = useMemo(
    () =>
      translation.trim() ? alignLyricsTranslation(parsed, parseEnhancedLyrics(translation)) : null,
    [parsed, translation],
  );
  const romanise = useMemo(() => romaniseLyrics(text), [text]);
  const badge = lyricsAvailability({
    synced: parsed.synced,
    plain: parsed.plainLines.length > 0,
  });
  const activeIndex = parsed.lines.reduce(
    (best, line, index) => (line.atMs <= positionMs ? index : best),
    -1,
  );
  const activeLine = activeIndex >= 0 ? parsed.lines[activeIndex] : undefined;
  const karaoke = activeLine
    ? karaokeProgress(activeLine, positionMs, parsed.lines[activeIndex + 1]?.atMs)
    : null;
  const savePlan = planLyricsSave({
    target,
    lines: parsed.lines,
    plain: parsed.plainLines.join('\n'),
    trackFileName: trackFileName || undefined,
    metadata: parsed.metadata,
  });

  const copySnippet = async () => {
    const snippet = shareLyricSnippet(
      parsed.lines,
      { fromIndex: Math.max(0, activeIndex), toIndex: Math.max(0, activeIndex) + 3 },
      { title: parsed.metadata.ti, artist: parsed.metadata.ar },
    );
    if (!snippet.ok) {
      setStatus(t('music.lyricsSnippetEmpty'));
      return;
    }
    await navigator.clipboard.writeText(snippet.card);
    setStatus(t('music.lyricsSnippetCopied'));
  };

  return (
    <div className="flex min-w-0 flex-col gap-3">
      <div>
        <p className="flex items-center gap-2 text-sm font-medium">
          <MicVocal className="size-4" /> {t('music.lyricsDepth')}
        </p>
        <p className="text-xs text-muted-foreground">{t('music.lyricsDepthHint')}</p>
      </div>

      <label className="flex flex-col gap-1 text-sm">
        {t('music.lyricsPaste')}
        <Textarea
          className="min-h-32 rounded-md border bg-transparent p-2 font-mono text-xs"
          value={text}
          onChange={(event) => setText(event.target.value)}
          placeholder={'[ti:Song]\n[00:01.00]<00:01.00>Word <00:01.50>by <00:02.00>word'}
          aria-label={'[ti:Song]\n[00:01.00]<00:01.00>Word <00:01.50>by <00:02.00>word'}
        />
      </label>

      <p className="text-xs text-muted-foreground">
        {t('music.lyricsBadge')}: {badge.badge}
        {parsed.wordSynced ? ` · ${t('music.lyricsWordSynced')}` : ''}
        {` · ${parsed.lines.length} ${t('music.lyricsLines')}`}
      </p>

      {parsed.lines.length > 0 && (
        <label className="flex items-center gap-2 text-sm">
          {t('music.lyricsPreviewPosition')}
          <input
            type="range"
            min={0}
            max={Math.max(1000, parsed.lines[parsed.lines.length - 1]?.atMs ?? 0)}
            step={100}
            value={positionMs}
            onChange={(event) => setPositionMs(Number(event.target.value))}
          />
          <span className="text-xs text-muted-foreground">{(positionMs / 1000).toFixed(1)}s</span>
        </label>
      )}

      <ol className="flex flex-col gap-1 text-sm">
        {parsed.lines.slice(0, 60).map((line, index) => (
          <li
            key={`${line.atMs}-${line.text}`}
            className={index === activeIndex ? 'font-medium' : 'text-muted-foreground'}
          >
            {line.words.length > 0 && index === activeIndex && karaoke
              ? line.words.map((word, wordIndex) => (
                  <span
                    key={`${word.atMs}-${word.text}`}
                    className={wordIndex <= karaoke.wordIndex ? 'text-foreground' : undefined}
                  >
                    {word.text}{' '}
                  </span>
                ))
              : romanised
                ? romaniseLyrics(line.text).text
                : line.text}
            {aligned?.pairs[index]?.translation && (
              <span className="ms-3 text-muted-foreground">
                {aligned.pairs[index]?.translation}
              </span>
            )}
          </li>
        ))}
        {parsed.plainLines.slice(0, 60).map((line) => (
          <li key={line} className="text-muted-foreground">
            {romanised ? romaniseLyrics(line).text : line}
          </li>
        ))}
      </ol>

      <label className="flex flex-col gap-1 text-sm">
        {t('music.lyricsTranslationPaste')}
        <Textarea
          className="min-h-20 rounded-md border bg-transparent p-2 font-mono text-xs"
          value={translation}
          onChange={(event) => setTranslation(event.target.value)}
        />
      </label>
      {aligned && (
        <p className="text-xs text-muted-foreground">
          {t('music.lyricsTranslationCoverage')}: {aligned.paired}/{aligned.total}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-2 text-sm">
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 hover:bg-muted disabled:opacity-50"
          disabled={!romanise.changed}
          onClick={() => setRomanised((value) => !value)}
        >
          {t('music.lyricsRomanise')} ({romanise.script})
        </Button>
        <Button
          variant="outline"
          size="sm"
          type="button"
          className="inline-flex h-7 items-center justify-center gap-1 rounded-(--button-radius) border border-border bg-transparent px-2.5 font-medium whitespace-nowrap transition-colors hover:bg-secondary hover:text-foreground disabled:cursor-not-allowed disabled:opacity-50 hover:bg-muted"
          onClick={() => void copySnippet()}
        >
          {t('music.lyricsShareSnippet')}
        </Button>
        <ChoiceSelect
          className="rounded-md border bg-transparent px-2 py-1"
          value={target}
          onValueChange={(event) => setTarget(event as 'sidecar' | 'embedded')}
          aria-label={t('music.lyricsSaveTarget')}
        >
          <option value="sidecar">{t('music.lyricsSaveSidecar')}</option>
          <option value="embedded">{t('music.lyricsSaveEmbedded')}</option>
        </ChoiceSelect>
        {target === 'sidecar' && (
          <Input
            className="rounded-md border bg-transparent px-2 py-1"
            value={trackFileName}
            onChange={(event) => setTrackFileName(event.target.value)}
            placeholder="Song.flac"
            aria-label={t('music.lyricsTrackFile')}
          />
        )}
      </div>
      <p className="text-xs text-muted-foreground">
        {savePlan.ok
          ? `${t('music.lyricsSaveReady')}: ${savePlan.fileName ?? savePlan.tagField ?? ''} · ${savePlan.undo}`
          : `${t('music.lyricsSaveProblems')}: ${savePlan.problems.join(', ')}`}
      </p>
      {status && <p className="text-xs text-muted-foreground">{status}</p>}
    </div>
  );
}
