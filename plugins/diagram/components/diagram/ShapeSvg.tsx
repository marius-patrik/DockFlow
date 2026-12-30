import type { ShapeKind } from '@dockflow/plugin-diagram/functions/diagram-model';

export function ShapeSvg({
  shape,
  fill,
  stroke,
  strokeWidth,
}: {
  shape: ShapeKind;
  fill: string;
  stroke: string;
  strokeWidth: number;
}) {
  const common = {
    fill,
    stroke,
    strokeWidth,
    vectorEffect: 'non-scaling-stroke' as const,
  };
  if (shape === 'actor') {
    return (
      <svg viewBox="0 0 100 100" className="h-full w-full" aria-hidden="true">
        <circle cx="50" cy="18" r="13" {...common} />
        <path
          d="M50 31 V62 M22 42 H78 M50 62 L30 92 M50 62 L70 92"
          fill="none"
          stroke={stroke}
          strokeWidth={strokeWidth + 1}
          strokeLinecap="round"
        />
      </svg>
    );
  }
  return (
    <svg
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      className="absolute inset-0 h-full w-full"
      aria-hidden="true"
    >
      {shape === 'rect' || shape === 'group' ? (
        <rect x="1" y="1" width="98" height="98" rx="3" {...common} />
      ) : shape === 'rounded' ? (
        <rect x="1" y="1" width="98" height="98" rx="18" {...common} />
      ) : shape === 'stadium' ? (
        <rect x="1" y="1" width="98" height="98" rx="49" {...common} />
      ) : shape === 'subroutine' ? (
        <>
          <rect x="1" y="1" width="98" height="98" rx="3" {...common} />
          <path d="M12 1 V99 M88 1 V99" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
        </>
      ) : shape === 'database' ? (
        <path
          d="M1 14 C1 4 99 4 99 14 V86 C99 96 1 96 1 86 Z M1 14 C1 24 99 24 99 14"
          {...common}
        />
      ) : shape === 'circle' ? (
        <ellipse cx="50" cy="50" rx="49" ry="49" {...common} />
      ) : shape === 'diamond' ? (
        <polygon points="50,1 99,50 50,99 1,50" {...common} />
      ) : shape === 'hexagon' ? (
        <polygon points="24,1 76,1 99,50 76,99 24,99 1,50" {...common} />
      ) : shape === 'parallelogram' ? (
        <polygon points="18,1 99,1 82,99 1,99" {...common} />
      ) : shape === 'parallelogram-alt' ? (
        <polygon points="1,1 82,1 99,99 18,99" {...common} />
      ) : shape === 'trapezoid' ? (
        <polygon points="18,1 82,1 99,99 1,99" {...common} />
      ) : shape === 'trapezoid-alt' ? (
        <polygon points="1,1 99,1 82,99 18,99" {...common} />
      ) : shape === 'note' ? (
        <>
          <polygon points="1,1 78,1 99,22 99,99 1,99" {...common} />
          <path d="M78 1 V22 H99" fill="none" stroke={stroke} strokeWidth={strokeWidth} />
        </>
      ) : (
        <polygon points="1,1 99,1 82,50 99,99 1,99" {...common} />
      )}
    </svg>
  );
}
