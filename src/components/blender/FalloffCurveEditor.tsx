import { useRef } from 'react';
import { Button } from '@/components/ui/button';

/** Curve editor (slice 19): draggable control points over an SVG
 * plot, used for the sculpt falloff curve and the pressure
 * response curve. Dragging a point vertically edits its value;
 * the curve is sampled linearly by the engine. */
interface Props {
  label: string;
  /** Control values 0..1 at evenly spaced t. */
  curve: number[];
  onChange: (curve: number[]) => void;
}

const WIDTH = 220;
const HEIGHT = 90;
const PAD = 8;

export function FalloffCurveEditor({ label, curve, onChange }: Props) {
  const svgRef = useRef<SVGSVGElement>(null);
  const points = curve.length >= 2 ? curve : [1, 0.75, 0.5, 0.25, 0];
  const x = (i: number) => PAD + (i / (points.length - 1)) * (WIDTH - PAD * 2);
  const y = (value: number) => PAD + (1 - value) * (HEIGHT - PAD * 2);

  const dragPoint = (index: number) => (event: React.PointerEvent) => {
    event.preventDefault();
    const svg = svgRef.current;
    if (!svg) return;
    const move = (moveEvent: PointerEvent) => {
      const rect = svg.getBoundingClientRect();
      const value = 1 - ((moveEvent.clientY - rect.top) / rect.height) * HEIGHT;
      const clamped = Math.min(1, Math.max(0, (value - PAD) / (HEIGHT - PAD * 2)));
      const next = [...points];
      next[index] = Math.round(clamped * 100) / 100;
      onChange(next);
    };
    const up = () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up);
  };

  return (
    <div>
      <p className="text-xs font-medium text-muted-foreground">{label}</p>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${WIDTH} ${HEIGHT}`}
        className="w-full rounded-md border border-input bg-background"
        role="img"
        aria-label={`${label} curve editor`}
      >
        <polyline
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          points={points.map((value, i) => `${x(i)},${y(value)}`).join(' ')}
        />
        {points.map((value, i) => (
          // biome-ignore lint/suspicious/noArrayIndexKey: curve points are positional
          <circle
            key={i}
            cx={x(i)}
            cy={y(value)}
            r="5"
            className="cursor-ns-resize fill-background stroke-current"
            onPointerDown={dragPoint(i)}
          />
        ))}
      </svg>
      <div className="flex flex-wrap gap-1">
        {(
          [
            ['Smooth', [1, 0.92, 0.71, 0.38, 0.12, 0]],
            ['Sharp', [1, 0.51, 0.22, 0.06, 0.01, 0]],
            ['Root', [1, 0.98, 0.91, 0.75, 0.5, 0]],
            ['Linear', [1, 0.8, 0.6, 0.4, 0.2, 0]],
            ['Constant', [1, 1, 1, 1, 1, 0]],
          ] as Array<[string, number[]]>
        ).map(([name, preset]) => (
          <Button key={name} size="sm" variant="outline" onClick={() => onChange([...preset])}>
            {name}
          </Button>
        ))}
      </div>
    </div>
  );
}
