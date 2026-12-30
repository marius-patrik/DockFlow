import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { AudioLines } from 'lucide-react';
import { type RefObject, useEffect, useRef } from 'react';
import { spectrumBars, type VisualisationMode, vuLevel } from '@/lib/video-audio';

export interface AnalyserGraph {
  context: AudioContext;
  analyser: AnalyserNode;
  left: AnalyserNode;
  right: AnalyserNode;
}
// One MediaElementSource per element, ever: creating a second throws,
// and disconnecting would mute playback, so the graph is kept for the
// element's lifetime (panel remounts reuse it via the WeakMap).
export const graphs = new WeakMap<HTMLMediaElement, AnalyserGraph>();

export function graphFor(element: HTMLMediaElement): AnalyserGraph {
  const existing = graphs.get(element);
  if (existing) return existing;
  const context = new AudioContext();
  const source = context.createMediaElementSource(element);
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  const splitter = context.createChannelSplitter(2);
  const left = context.createAnalyser();
  const right = context.createAnalyser();
  left.fftSize = 1024;
  right.fftSize = 1024;
  source.connect(analyser);
  analyser.connect(context.destination);
  source.connect(splitter);
  splitter.connect(left, 0);
  splitter.connect(right, 1);
  const graph = { context, analyser, left, right };
  graphs.set(element, graph);
  return graph;
}

/** Spectrum / scope / VU / cover overlay for audio-only playback. */
export function VideoAudioVisualisation({
  videoRef,
  mode,
  title,
  artist,
  album,
  outputDeviceId,
}: {
  videoRef: RefObject<HTMLVideoElement | null>;
  mode: VisualisationMode;
  title: string;
  artist: string | null;
  album: string | null;
  outputDeviceId: string;
}) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (mode === 'off' || mode === 'cover') return;
    const element = videoRef.current;
    const canvas = canvasRef.current;
    if (!element || !canvas) return;
    const graph = graphFor(element);
    void graph.context.resume().catch((error) => {
      ignoreCaughtError(
        'resume video audio context',
        error,
        'autoplay policy can keep the context suspended; playback continues',
      );
    });
    const sinkContext = graph.context as AudioContext & {
      setSinkId?: (deviceId: string) => Promise<void>;
    };
    if (outputDeviceId && sinkContext.setSinkId)
      void sinkContext.setSinkId(outputDeviceId).catch((error) => {
        ignoreCaughtError(
          'route video audio output',
          error,
          'the selected output may be unavailable; the default output stays in use',
        );
      });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    let frame = 0;
    let timer: ReturnType<typeof setInterval> | null = null;
    const draw = () => {
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      const { width, height } = canvas;
      ctx.clearRect(0, 0, width, height);
      const colour =
        getComputedStyle(document.documentElement).getPropertyValue('--primary').trim() ||
        '#ffffff';
      ctx.fillStyle = colour;
      ctx.strokeStyle = colour;
      if (mode === 'spectrum') {
        const data = new Uint8Array(graph.analyser.frequencyBinCount);
        graph.analyser.getByteFrequencyData(data);
        const bars = spectrumBars(data, 48);
        const barWidth = width / bars.length;
        bars.forEach((value, index) => {
          const barHeight = Math.max(2, value * height);
          ctx.fillRect(index * barWidth + 1, height - barHeight, barWidth - 2, barHeight);
        });
      } else if (mode === 'scope') {
        const data = new Uint8Array(graph.analyser.fftSize);
        graph.analyser.getByteTimeDomainData(data);
        ctx.lineWidth = 2;
        ctx.beginPath();
        data.forEach((sample, index) => {
          const x = (index / data.length) * width;
          const y = (sample / 255) * height;
          if (index === 0) ctx.moveTo(x, y);
          else ctx.lineTo(x, y);
        });
        ctx.stroke();
      } else {
        const leftData = new Uint8Array(graph.left.fftSize);
        const rightData = new Uint8Array(graph.right.fftSize);
        graph.left.getByteTimeDomainData(leftData);
        graph.right.getByteTimeDomainData(rightData);
        const levels = [vuLevel(leftData), vuLevel(rightData)];
        levels.forEach((level, index) => {
          const y = height / 2 + (index === 0 ? -36 : 12);
          const rmsWidth = ((level.rmsDb + 60) / 60) * width;
          const peakX = ((level.peakDb + 60) / 60) * width;
          ctx.globalAlpha = 0.55;
          ctx.fillRect(0, y, rmsWidth, 20);
          ctx.globalAlpha = 1;
          ctx.fillRect(peakX - 2, y, 4, 20);
          ctx.font = '12px sans-serif';
          ctx.fillText(`${index === 0 ? 'L' : 'R'} ${level.peakDb.toFixed(1)} dB`, 8, y - 6);
        });
      }
    };
    if (reduced) {
      draw();
      timer = setInterval(draw, 500);
    } else {
      const loop = () => {
        draw();
        frame = requestAnimationFrame(loop);
      };
      loop();
    }
    return () => {
      cancelAnimationFrame(frame);
      if (timer) clearInterval(timer);
    };
  }, [mode, videoRef, outputDeviceId]);

  if (mode === 'off') return null;
  if (mode === 'cover') {
    return (
      <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-background text-center">
        <div>
          <AudioLines className="mx-auto mb-3 size-16 text-muted-foreground" />
          <p className="text-lg font-medium">{title}</p>
          {artist ? <p className="text-sm text-muted-foreground">{artist}</p> : null}
          {album ? <p className="text-sm text-muted-foreground">{album}</p> : null}
        </div>
      </div>
    );
  }
  return (
    <canvas
      ref={canvasRef}
      width={960}
      height={540}
      aria-label={`Audio ${mode} visualisation`}
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
