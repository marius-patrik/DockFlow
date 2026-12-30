import { appendDictation } from '@dockflow/lib/panel-ux/append-dictation';
import { dictationLocale } from '@dockflow/lib/panel-ux/dictation-locale';
import { useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import type { AgentVoiceStatus } from '../agent-host/agent-host-types';
import { getAgentHost } from '../agent-host/get-agent-host';

/**
 * Voice input for the Agent composer (UX §20, TODO row 63): Web
 * Speech recognition where the browser provides it, interim words
 * shown live, final transcripts appended to the draft for review —
 * dictation never sends. Where recognition is absent no mic renders,
 * so there is no dead control. Blocked microphone and not-heard
 * states explain themselves through the shared VoiceInput surface.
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
  abort: () => void;
}

function recognitionConstructor(): (new () => Recognition) | null {
  if (typeof window === 'undefined') return null;
  const scope = window as unknown as Record<string, unknown>;
  const ctor = scope.SpeechRecognition ?? scope.webkitSpeechRecognition;
  return typeof ctor === 'function' ? (ctor as new () => Recognition) : null;
}

export function VoiceDictation({
  value,
  onValueChange,
  disabled,
}: {
  value: string;
  onValueChange: (value: string) => void;
  disabled?: boolean;
}) {
  const { t, i18n } = useTranslation();
  const VoiceInput = getAgentHost().hairline.voiceInput;
  const [status, setStatus] = useState<AgentVoiceStatus>('idle');
  const [interim, setInterim] = useState('');
  const [startedAt, setStartedAt] = useState<number | undefined>(undefined);
  const recognitionRef = useRef<Recognition | null>(null);
  const cancelledRef = useRef(false);
  const valueRef = useRef(value);
  valueRef.current = value;
  const changeRef = useRef(onValueChange);
  changeRef.current = onValueChange;
  const supported = recognitionConstructor() !== null;

  useEffect(
    () => () => {
      cancelledRef.current = true;
      recognitionRef.current?.abort();
    },
    [],
  );

  if (!supported || disabled) return null;

  const start = () => {
    const Ctor = recognitionConstructor();
    if (!Ctor) return;
    cancelledRef.current = false;
    const recognition = new Ctor();
    recognition.lang = dictationLocale(i18n.language);
    recognition.continuous = true;
    recognition.interimResults = true;
    recognition.onresult = (event) => {
      let heard = '';
      for (let index = event.resultIndex; index < event.results.length; index++) {
        const result = event.results[index];
        if (!result) continue;
        if (result.isFinal) {
          changeRef.current(appendDictation(valueRef.current, result[0].transcript));
        } else {
          heard += result[0].transcript;
        }
      }
      setInterim(heard.trim());
    };
    recognition.onerror = (event) => {
      if (cancelledRef.current || event.error === 'aborted') return;
      setStatus(
        event.error === 'not-allowed' || event.error === 'service-not-allowed'
          ? 'blocked'
          : 'error',
      );
      setInterim('');
    };
    recognition.onend = () => {
      recognitionRef.current = null;
      setInterim('');
      setStartedAt(undefined);
      setStatus((current) => (current === 'listening' ? 'idle' : current));
    };
    recognitionRef.current = recognition;
    setInterim('');
    setStartedAt(Date.now());
    setStatus('listening');
    recognition.start();
  };

  const stop = () => recognitionRef.current?.stop();
  const cancel = () => {
    cancelledRef.current = true;
    recognitionRef.current?.abort();
    recognitionRef.current = null;
    setInterim('');
    setStartedAt(undefined);
    setStatus('idle');
  };

  return (
    <VoiceInput
      status={status}
      {...(interim ? { transcript: interim } : {})}
      {...(startedAt !== undefined ? { startedAt } : {})}
      onStart={start}
      onStop={stop}
      onCancel={cancel}
      errorText={status === 'blocked' ? t('panelUx.voiceBlocked') : t('panelUx.voiceNotHeard')}
      className={status === 'idle' ? 'shrink-0' : 'w-72 max-w-[70vw] shrink-0'}
    />
  );
}
