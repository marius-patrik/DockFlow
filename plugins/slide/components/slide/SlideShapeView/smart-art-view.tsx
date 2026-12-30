import { withContentKeys } from '@dockflow/lib/with-content-keys';
import {
  SMARTART_PALETTE,
  smartArtNodes,
} from '@dockflow/plugin-slide/functions/slide-illustrations';
import type { SlideShape } from '@dockflow/plugin-slide/functions/slide-model';

export function SmartArtView({ shape, fontScale }: { shape: SlideShape; fontScale: number }) {
  const nodes = smartArtNodes(shape.smartArtLayout, shape.smartArtItems);
  return (
    <div className="relative h-full w-full" role="img" aria-label={shape.altText || 'SmartArt'}>
      {withContentKeys(nodes, (node) => `${node.x}:${node.y}`).map(({ key, item: node }) => (
        <div
          key={key}
          className="absolute flex items-center justify-center overflow-hidden text-center text-white"
          style={{
            left: `${node.x * 100}%`,
            top: `${node.y * 100}%`,
            width: `${node.w * 100}%`,
            height: `${node.h * 100}%`,
            background: SMARTART_PALETTE[node.accent % SMARTART_PALETTE.length],
            borderRadius: node.geometry === 'ellipse' ? '50%' : '10% / 18%',
            clipPath:
              node.geometry === 'chevron'
                ? 'polygon(0 0, 82% 0, 100% 50%, 82% 100%, 0 100%, 14% 50%)'
                : node.geometry === 'trapezoid'
                  ? 'polygon(6% 0, 94% 0, 100% 100%, 0 100%)'
                  : undefined,
            fontSize: Math.max(9, 15 * fontScale),
            padding: '2%',
          }}
        >
          {node.text}
        </div>
      ))}
    </div>
  );
}
