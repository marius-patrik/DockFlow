import { HoverAnimatedIcon } from '@dockflow/plugin-document/components/pdf/animated-icon';
import type { Editor } from '@tiptap/react';
import { MicIcon, MicOffIcon, XIcon } from 'lucide-animated';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { HoverAnimatedIcon } from '@/components/pdf/hover-animated-icon';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { defaultDictationLanguage } from '@/lib/document/default-dictation-language';
import type { DictationSegment } from '@/lib/document/dictation';
import { dictationCommandHelp } from '@/lib/document/dictation-command-help';
import { dictationLanguages } from '@/lib/document/dictation-languages';
import { parseDictation } from '@/lib/document/parse-dictation';

/**
 * Transient Dictate bar (find-bar pattern): Web Speech recognition when
 * the browser provides it, interim preview, final transcripts inserted
 * at the cursor through the shared command parser. Typed/pasted
 * transcripts run through the same parser when recognition is absent.
 */

interface RecognitionResult {
  isFinal: boolean;
  0: { transcript: string };
}
interface RecognitionEvent {
  resultIndex: number;
  results: ArrayLike<RecognitionResult>;
}
interface Recognition {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((event: RecognitionEvent) => void) | null;
  onerror: ((event: { error: string }) => void) | null;
  onend: (() => void) | null;
  start: () => void;
  stop: () => void;
}

function recognitionConstructor(): (new () => Recognition) | null {
  const scope = window as unknown as Record<string, unknown>;
  const ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => Recognition) : null;
}

function deleteBefore(editor: Editor, pattern: RegExp) {
  const { from } = editor.state.selection;
  const before = editor.state.doc.textBetween(Math.max(0, from - 2000), from, '\n');
  const match = before.match(pattern);
  if (!match) return;
  editor
    .chain()
    .focus()
    .deleteRange({ from: from - match[0].length, to: from })
    .run();
}

export function insertDictation(editor: Editor, segments: DictationSegment[]) {
  for (const segment of segments) {
    if (segment.kind === 'text') {
      if (segment.text) editor.chain().focus().insertContent(segment.text).run();
    } else if (segment.action === 'new-paragraph') {
      editor.chain().focus().splitBlock().run();
    } else if (segment.action === 'new-line') {
      editor.chain().focus().setHardBreak().run();
    } else if (segment.action === 'delete-word') {
      deleteBefore(editor, /\s*\S+\s*$/);
    } else if (segment.action === 'delete-sentence') {
      deleteBefore(editor, /[^.!?\n]*[.!?]?\s*$/);
    } else if (segment.action === 'undo') {
      editor.commands.undo();
    }
  }
}

export function DocumentDictateBar({ editor, onClose }: { editor: Editor; onClose: () => void }) {
  const { t, i18n } = useTranslation();
  const [language, setLanguage] = useState(
    () =>
      readScopedMirror('dockflow-document-dictate-language') ??
      defaultDictationLanguage([i18n.language, ...navigator.languages]),
  );
  const [listening, setListening] = useState(false);
  const [interim, setInterim] = useState('');
  const [error, setError] = useState('');
  const [draft, setDraft] = useState('');
  const recognitionRef = useRef<Recognition | null>(null);
  const capitalizeRef = useRef(true);
  const supported = recognitionConstructor() !== null;

  const applyTranscript = (transcript: string) => {
    const { segments, capitalizeNext } = parseDictation(transcript, {
      capitalizeFirst: capitalizeRef.current,
    });
    capitalizeRef.current = capitalizeNext;
    insertDictation(editor, segments);
  };
  const applyRef = useRef(applyTranscript);
  applyRef.current = applyTranscript;

  useEffect(
    () => () => {
      recognitionRef.current?.stop();
    },
    [],
  );

  const toggle = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = recognitionConstructor();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang = language;
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let preview = '';
      for (let i = event.resultIndex; i < event.results.length; i += 1) {
        const result = event.results[i];
        const transcript = result?.[0]?.transcript;
        if (!result || transcript === undefined) continue;
        if (result.isFinal) applyRef.current(transcript);
        else preview += transcript;
      }
      setInterim(preview);
    };
    recognition.onerror = (event) => {
      setError(event.error);
      setListening(false);
    };
    recognition.onend = () => setListening(false);
    recognitionRef.current = recognition;
    setError('');
    try {
      recognition.start();
      setListening(true);
    } catch {
      setError('not-allowed');
    }
  };

  return (
    <div className="flex shrink-0 flex-col gap-2 border-b border-border bg-(--shell-background) px-2 py-2 text-xs">
      <div className="flex flex-wrap items-center gap-2">
        <span className="font-medium">{t('document.dictate', 'Dictate')}</span>
        <select
          aria-label={t('document.dictateLanguage', 'Dictation language')}
          className="h-7 rounded-md border border-border bg-transparent px-1 text-xs"
          value={language}
          onChange={(event) => {
            setLanguage(event.target.value);
            writeScopedMirror('dockflow-document-dictate-language', event.target.value);
          }}
        >
          {dictationLanguages().map((entry) => (
            <option key={entry.code} value={entry.code}>
              {entry.label}
            </option>
          ))}
        </select>
        <Button size="sm" className="h-7 text-xs" disabled={!supported} onClick={toggle}>
          <HoverAnimatedIcon icon={listening ? MicOffIcon : MicIcon} className="size-3.5" />
          {listening
            ? t('document.dictateStop', 'Stop')
            : t('document.dictateStart', 'Start dictating')}
        </Button>
        {listening ? (
          <span className="flex items-center gap-1 opacity-70">
            <span className="size-2 animate-pulse rounded-full bg-destructive" />
            {t('document.dictateListening', 'Listening…')}
          </span>
        ) : null}
        <span className="flex-1" />
        <Button size="sm" variant="ghost" className="h-7 px-1" onClick={onClose}>
          <HoverAnimatedIcon icon={XIcon} className="size-3.5" />
        </Button>
      </div>
      {!supported ? (
        <p className="opacity-70">
          {t(
            'document.dictateUnsupported',
            'Speech recognition is not available in this browser. Type or paste a transcript below — punctuation commands still apply.',
          )}
        </p>
      ) : null}
      {error ? (
        <p className="text-destructive">
          {t('document.dictateError', { error, defaultValue: `Dictation error: ${error}` })}
        </p>
      ) : null}
      {interim ? <p className="italic opacity-70">{interim}</p> : null}
      <div className="flex items-center gap-2">
        <Input
          value={draft}
          className="h-7 max-w-xl text-xs"
          placeholder={t('document.dictateTranscript', 'Transcript… (e.g. hello world period)')}
          onChange={(event) => setDraft(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter' && draft.trim()) {
              applyTranscript(draft);
              setDraft('');
            }
          }}
        />
        <Button
          size="sm"
          variant="ghost"
          className="h-7 text-xs"
          onClick={() => {
            if (!draft.trim()) return;
            applyTranscript(draft);
            setDraft('');
          }}
        >
          {t('document.dictateInsert', 'Insert')}
        </Button>
        <span className="opacity-60">
          {dictationCommandHelp(i18n.language)
            .map(([command, result]) => `${command} → ${result}`)
            .join(' · ')}
        </span>
      </div>
    </div>
  );
}
