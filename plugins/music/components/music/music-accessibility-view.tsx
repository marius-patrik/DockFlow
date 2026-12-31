import { ChoiceSelect } from '@dockflow/lib/components/choice-select';
import { Button } from '@dockflow/lib/components/ui/button';
import { Checkbox } from '@dockflow/lib/components/ui/checkbox';
import { Input } from '@dockflow/lib/components/ui/input';
import { RadioGroup, RadioGroupItem } from '@dockflow/lib/components/ui/radio-group';
import { toast } from '@dockflow/lib/components/ui/toast';
import { isColourblindPalette } from '@dockflow/lib/is-colourblind-palette';
import { parseVoiceCommand } from '@dockflow/lib/parse-voice-command';
import {
  COLOURBLIND_PALETTES,
  type MusicAccessibilityPrefs,
  type MusicPaletteId,
  type MusicVoiceCommand,
} from '@dockflow/plugin-music/functions/music-accessibility';
import { Mic, MicOff } from 'lucide-react';
import { useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';

/**
 * Music slice 24: Accessibility section — prefs (announcements,
 * large targets, high-contrast text, colour-blind palette, motion,
 * captions) plus voice control. Speech recognition is the browser's
 * Web Speech API where provided; the typed fallback runs the same
 * deterministic EN/CS/SK parser, so behaviour is identical.
 */

interface SpeechRecognitionLike {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((event: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onend: (() => void) | null;
  onerror: (() => void) | null;
}

function speechRecognitionCtor(): (new () => SpeechRecognitionLike) | null {
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionLike;
    webkitSpeechRecognition?: new () => SpeechRecognitionLike;
  };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
}

const PALETTE_OPTIONS: Array<{ id: MusicPaletteId; labelKey: string }> = [
  { id: 'artwork', labelKey: 'music.a11yPaletteArtwork' },
  { id: 'accent', labelKey: 'music.a11yPaletteAccent' },
  { id: 'okabe-ito', labelKey: 'music.a11yPaletteOkabe' },
  { id: 'tol-bright', labelKey: 'music.a11yPaletteTol' },
  { id: 'monochrome', labelKey: 'music.a11yPaletteMono' },
];

export function MusicAccessibilityView({
  prefs,
  onPrefs,
  onVoiceCommand,
}: {
  prefs: MusicAccessibilityPrefs;
  onPrefs: (prefs: MusicAccessibilityPrefs) => void;
  onVoiceCommand: (command: MusicVoiceCommand) => void;
}) {
  const { t, i18n } = useTranslation();
  const [listening, setListening] = useState(false);
  const [typed, setTyped] = useState('');
  const recognitionRef = useRef<SpeechRecognitionLike | null>(null);
  const supported = typeof window !== 'undefined' && speechRecognitionCtor() !== null;

  const runText = (text: string) => {
    const command = parseVoiceCommand(text);
    if (!command) {
      toast.add({ type: 'error', title: t('music.a11yVoiceUnknown') });
      return;
    }
    toast.add({ type: 'info', title: t('music.a11yVoiceHeard', { text }) });
    onVoiceCommand(command);
  };

  const toggleListening = () => {
    if (listening) {
      recognitionRef.current?.stop();
      setListening(false);
      return;
    }
    const Ctor = speechRecognitionCtor();
    if (!Ctor) return;
    const recognition = new Ctor();
    recognition.lang =
      i18n.language === 'cs' ? 'cs-CZ' : i18n.language === 'sk' ? 'sk-SK' : 'en-GB';
    recognition.interimResults = false;
    recognition.maxAlternatives = 1;
    recognition.onresult = (event) => {
      const transcript = event.results[0]?.[0]?.transcript ?? '';
      if (transcript) runText(transcript);
    };
    recognition.onend = () => setListening(false);
    recognition.onerror = () => setListening(false);
    recognitionRef.current = recognition;
    recognition.start();
    setListening(true);
  };

  const toggleRow = (label: string, checked: boolean, onChange: (value: boolean) => void) => (
    <label className="flex items-center justify-between gap-3 text-sm">
      <span>{label}</span>
      <Checkbox checked={checked} onCheckedChange={(event) => onChange(event)} className="size-5" />
    </label>
  );

  return (
    <div className="flex max-w-xl flex-col gap-5">
      <p className="text-sm text-muted-foreground">{t('music.a11yHint')}</p>

      <div className="flex flex-col gap-3 rounded-md border p-3">
        {toggleRow(t('music.a11yAnnounce'), prefs.announceTrackChanges, (value) =>
          onPrefs({ ...prefs, announceTrackChanges: value }),
        )}
        {toggleRow(t('music.a11yLargeTargets'), prefs.largeTargets, (value) =>
          onPrefs({ ...prefs, largeTargets: value }),
        )}
        {toggleRow(t('music.a11yHighContrast'), prefs.highContrastText, (value) =>
          onPrefs({ ...prefs, highContrastText: value }),
        )}
        {toggleRow(t('music.a11yCaptions'), prefs.captionsEnabled, (value) =>
          onPrefs({ ...prefs, captionsEnabled: value }),
        )}
        <label className="flex items-center justify-between gap-3 text-sm">
          <span>{t('music.a11yMotion')}</span>
          <ChoiceSelect
            value={prefs.motion}
            onValueChange={(event) =>
              onPrefs({ ...prefs, motion: event as MusicAccessibilityPrefs['motion'] })
            }
            className="rounded-md border bg-background px-2 py-1.5 text-sm"
          >
            <option value="system">{t('music.a11yMotionSystem')}</option>
            <option value="reduced">{t('music.a11yMotionReduced')}</option>
            <option value="full">{t('music.a11yMotionFull')}</option>
          </ChoiceSelect>
        </label>
      </div>

      <div className="rounded-md border p-3">
        <p className="mb-2 text-sm font-medium">{t('music.a11yPalette')}</p>
        <RadioGroup
          className="flex flex-col gap-2"
          name="music-palette"
          value={prefs.palette}
          onValueChange={(value) => onPrefs({ ...prefs, palette: value as MusicPaletteId })}
        >
          {PALETTE_OPTIONS.map((option) => (
            <label
              key={option.id}
              htmlFor={`music-palette-${option.id}`}
              className="flex items-center gap-3 text-sm"
            >
              <RadioGroupItem
                id={`music-palette-${option.id}`}
                value={option.id}
                className="size-4"
              />
              <span className="flex-1">{t(option.labelKey)}</span>
              {isColourblindPalette(option.id) && (
                <span className="flex gap-1" aria-hidden>
                  {COLOURBLIND_PALETTES[option.id].map((colour) => (
                    <span
                      key={colour}
                      className="size-4 rounded-sm border"
                      style={{ background: colour }}
                    />
                  ))}
                </span>
              )}
            </label>
          ))}
        </RadioGroup>
      </div>

      <div className="rounded-md border p-3">
        <p className="mb-1 text-sm font-medium">{t('music.a11yVoiceTitle')}</p>
        <p className="mb-3 text-sm text-muted-foreground">{t('music.a11yVoiceHint')}</p>
        {supported ? (
          <Button
            variant="plain"
            size="none"
            type="button"
            onClick={toggleListening}
            aria-pressed={listening}
            className="mb-3 flex min-h-11 items-center gap-2 rounded-md border px-3 text-sm"
          >
            {listening ? <MicOff className="size-4" /> : <Mic className="size-4" />}
            {listening ? t('music.a11yVoiceStop') : t('music.a11yVoiceStart')}
          </Button>
        ) : (
          <p className="mb-3 text-sm text-muted-foreground">{t('music.a11yVoiceUnsupported')}</p>
        )}
        <form
          className="flex gap-2"
          onSubmit={(event) => {
            event.preventDefault();
            if (typed.trim()) runText(typed.trim());
            setTyped('');
          }}
        >
          <Input
            value={typed}
            onChange={(event) => setTyped(event.target.value)}
            placeholder={t('music.a11yVoicePlaceholder')}
            aria-label={t('music.a11yVoiceTitle')}
            className="min-w-0 flex-1 rounded-md border bg-background px-2 py-1.5 text-sm"
          />
          <Button
            variant="plain"
            size="none"
            type="submit"
            className="rounded-md border px-3 text-sm"
          >
            {t('music.a11yVoiceRun')}
          </Button>
        </form>
      </div>

      <div className="rounded-md border p-3">
        <p className="mb-1 text-sm font-medium">{t('music.a11yKeyboardTitle')}</p>
        <p className="text-sm text-muted-foreground">{t('music.a11yKeyboardHint')}</p>
      </div>
    </div>
  );
}
