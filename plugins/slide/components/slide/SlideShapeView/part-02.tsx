import { Textarea } from '@dockflow/lib/components/ui/textarea';
import { fillCss } from '@dockflow/plugin-slide/functions/fill-css';
import { galleryShape } from '@dockflow/plugin-slide/functions/gallery-shape';
import { paragraphRangeAt } from '@dockflow/plugin-slide/functions/paragraph-range-at';
import { shapeEffectCss } from '@dockflow/plugin-slide/functions/shape-effect-css';
import { shapeTransform3d } from '@dockflow/plugin-slide/functions/shape-transform3d';
import { smartCutSpacing } from '@dockflow/plugin-slide/functions/smart-cut-spacing';
import { smartPasteSpacing } from '@dockflow/plugin-slide/functions/smart-paste-spacing';
import { wordRangeAt } from '@dockflow/plugin-slide/functions/word-range-at';
/** Part 2 of 2 — split from ../SlideShapeView.tsx; entry re-exports all parts. */

import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { withContentKeys } from '@dockflow/lib/with-content-keys';
import type { CSSProperties } from 'react';

import { characterCss, SLIDE_FONT_SIZE } from '../../../functions/slide-font';
import {
  autoFitHeightIn,
  lineSpacingCss,
  shiftListLevels,
  textAlignCss,
} from '../../../functions/slide-paragraph';
import type { SlideShapeViewProps } from './part-01';
import { ChartView, CLIP_PATHS, IconView, ParagraphText, SmartArtView, TableView } from './part-01';

export function SlideShapeView(props: SlideShapeViewProps) {
  const { shape, fontScale, selected, editing, interactive } = props;
  if (shape.hidden && !interactive) return null;
  const pct = (v: number, total: number) => `${(v / total) * 100}%`;
  const textStyle: CSSProperties = {
    ...(characterCss(shape) as CSSProperties),
    fontSize: shape.fontSize * fontScale,
    ...(textAlignCss(shape) as CSSProperties),
    lineHeight: lineSpacingCss(shape, fontScale),
  };
  const clipPath = galleryShape(shape.geometry)?.clip ?? CLIP_PATHS[shape.kind];
  const justify =
    shape.valign === 'middle' ? 'center' : shape.valign === 'bottom' ? 'flex-end' : 'flex-start';
  const content = (
    <>
      {shape.kind === 'image' && shape.picturePlaceholder && !shape.imageDataUrl && (
        <div className="flex h-full w-full items-center justify-center border-2 border-dashed border-border bg-muted text-muted-foreground">
          <span style={{ fontSize: SLIDE_FONT_SIZE.small * fontScale }}>
            ▦ {shape.text || 'Click to add picture'}
          </span>
        </div>
      )}
      {shape.kind === 'image' && shape.imageDataUrl && (
        <div
          className="h-full w-full overflow-hidden"
          style={{
            borderRadius:
              shape.frameShape === 'oval' ? '50%' : shape.frameShape === 'rounded' ? '8%' : 0,
          }}
        >
          <img
            src={shape.imageDataUrl}
            alt={shape.altText}
            draggable={false}
            style={{
              width: `${100 / Math.max(0.1, 1 - (shape.cropLeftPct + shape.cropRightPct) / 100)}%`,
              height: `${100 / Math.max(0.1, 1 - (shape.cropTopPct + shape.cropBottomPct) / 100)}%`,
              maxWidth: 'none',
              objectFit: 'fill',
              transform: `translate(${-shape.cropLeftPct}%, ${-shape.cropTopPct}%)`,
              filter: `brightness(${1 + shape.imageBrightness / 100}) contrast(${1 + shape.imageContrast / 100})${shape.imageGrayscale ? ' grayscale(1)' : ''}`,
            }}
          />
        </div>
      )}
      {shape.kind === 'table' && <TableView shape={shape} accent={props.accent} />}
      {shape.kind === 'chart' && <ChartView shape={shape} />}
      {shape.kind === 'icon' && <IconView shape={shape} />}
      {shape.kind === 'smartart' && <SmartArtView shape={shape} fontScale={fontScale} />}
      {(shape.kind === 'video' || shape.kind === 'audio' || shape.kind === 'cameo') && (
        <div
          className="flex h-full w-full items-center justify-center overflow-hidden bg-black/85 text-white"
          style={{
            borderRadius:
              shape.kind === 'cameo'
                ? shape.cameoShape === 'oval' || shape.cameoShape === 'circle'
                  ? '50%'
                  : shape.cameoShape === 'rounded'
                    ? '8%'
                    : 0
                : 0,
            filter:
              shape.kind === 'cameo' && shape.cameoEffect === 'grayscale'
                ? 'grayscale(1)'
                : undefined,
          }}
        >
          {shape.kind === 'cameo' ? (
            <span style={{ fontSize: SLIDE_FONT_SIZE.small * fontScale }}>
              ◉ {shape.text || 'Camera'}
            </span>
          ) : !shape.mediaSource ? (
            <span style={{ fontSize: SLIDE_FONT_SIZE.small * fontScale }}>
              {shape.kind === 'audio' ? '♪' : '▶'} {shape.name || shape.kind}
            </span>
          ) : /youtube-nocookie\.com\/embed|player\.vimeo\.com/.test(shape.mediaSource) ? (
            <iframe
              src={shape.mediaSource}
              title={shape.altText || shape.name || 'Video'}
              className="h-full w-full border-0"
              allow="accelerometer; autoplay; encrypted-media; picture-in-picture"
              allowFullScreen
            />
          ) : shape.kind === 'audio' ? (
            <audio
              src={shape.mediaSource}
              controls
              loop={shape.mediaLoop}
              muted={shape.mediaMuted}
              autoPlay={shape.mediaStart === 'automatically'}
              className="w-full"
              aria-label={shape.altText || shape.name}
            >
              {shape.mediaCaptionsShown && shape.mediaCaptionsVtt && (
                <track
                  kind="captions"
                  label={shape.mediaCaptionLabel}
                  src={`data:text/vtt;charset=utf-8,${encodeURIComponent(shape.mediaCaptionsVtt)}`}
                  default
                />
              )}
            </audio>
          ) : (
            <video
              src={shape.mediaSource}
              poster={shape.mediaPosterDataUrl}
              controls
              loop={shape.mediaLoop}
              muted={shape.mediaMuted}
              autoPlay={shape.mediaStart === 'automatically'}
              className="h-full w-full object-contain"
              aria-label={shape.altText || shape.name}
            >
              {shape.mediaCaptionsShown && shape.mediaCaptionsVtt && (
                <track
                  kind="captions"
                  label={shape.mediaCaptionLabel}
                  src={`data:text/vtt;charset=utf-8,${encodeURIComponent(shape.mediaCaptionsVtt)}`}
                  default
                />
              )}
            </video>
          )}
        </div>
      )}
      {shape.kind === 'ink' && shape.inkPoints.length > 0 && (
        <svg
          className="absolute inset-0 h-full w-full overflow-visible"
          viewBox={`${shape.x} ${shape.y} ${Math.max(shape.w, 0.05)} ${Math.max(shape.h, 0.05)}`}
          preserveAspectRatio="none"
          aria-hidden="true"
        >
          {withContentKeys(shape.inkPoints.slice(1), (pt) => `${pt.x}:${pt.y}:${pt.pressure}`).map(
            ({ key, item: pt }, i) => {
              const prev = shape.inkPoints[i] ?? pt;
              const widthPt =
                shape.inkTool === 'highlighter'
                  ? shape.inkWidthPt
                  : Math.max(0.25, shape.inkWidthPt * (0.4 + pt.pressure * 1.2));
              return (
                <line
                  key={key}
                  x1={prev.x}
                  y1={prev.y}
                  x2={pt.x}
                  y2={pt.y}
                  stroke={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
                  strokeWidth={widthPt / 72}
                  strokeLinecap="round"
                  strokeDasharray={
                    shape.dash === 'dash'
                      ? '0.08 0.05'
                      : shape.dash === 'dot'
                        ? '0.01 0.05'
                        : undefined
                  }
                />
              );
            },
          )}
          {shape.inkClosed && shape.inkPoints.length > 2 && (
            <line
              x1={shape.inkPoints[shape.inkPoints.length - 1]?.x ?? 0}
              y1={shape.inkPoints[shape.inkPoints.length - 1]?.y ?? 0}
              x2={shape.inkPoints[0]?.x ?? 0}
              y2={shape.inkPoints[0]?.y ?? 0}
              stroke={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
              strokeWidth={shape.inkWidthPt / 72}
              strokeLinecap="round"
            />
          )}
        </svg>
      )}
      {editing && interactive ? (
        <Textarea
          className="h-full w-full resize-none bg-transparent outline-none"
          style={textStyle}
          value={shape.text}
          spellCheck={props.spellcheck ?? true}
          ref={(element) => {
            if (element && document.activeElement !== element) element.focus();
          }}
          onChange={(e) => props.onTextChange?.(shape, e.target.value)}
          onBlur={props.onEditEnd}
          onPointerDown={(e) => e.stopPropagation()}
          onDoubleClick={(e) => {
            // Double-click selects the word (slice 9, §2.6).
            const range = wordRangeAt(shape.text, e.currentTarget.selectionStart ?? 0);
            e.currentTarget.setSelectionRange(range.start, range.end);
          }}
          onClick={(e) => {
            // Triple-click selects the paragraph.
            if (e.detail !== 3) return;
            const range = paragraphRangeAt(shape.text, e.currentTarget.selectionStart ?? 0);
            e.currentTarget.setSelectionRange(range.start, range.end);
          }}
          onDragStart={(e) => {
            const el = e.currentTarget;
            const selectedText = shape.text.slice(el.selectionStart ?? 0, el.selectionEnd ?? 0);
            if (!selectedText) return;
            e.dataTransfer.setData('text/plain', selectedText);
            e.dataTransfer.setData(
              'application/x-dockflow-slide-text',
              JSON.stringify({
                shapeId: shape.id,
                start: el.selectionStart ?? 0,
                end: el.selectionEnd ?? 0,
              }),
            );
            e.dataTransfer.effectAllowed = 'copyMove';
          }}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            // Drag text move/copy with smart spacing (slice 9, §2.6).
            const dropped = e.dataTransfer.getData('text/plain');
            if (!dropped) return;
            e.preventDefault();
            const el = e.currentTarget;
            const caret = el.selectionStart ?? shape.text.length;
            const before = shape.text.slice(0, caret);
            const after = shape.text.slice(el.selectionEnd ?? caret);
            let source: { shapeId: string; start: number; end: number } | null = null;
            try {
              source = JSON.parse(
                e.dataTransfer.getData('application/x-dockflow-slide-text') || 'null',
              );
            } catch (error) {
              ignoreCaughtError(
                'parse dropped slide text source',
                error,
                'a foreign or corrupt drag payload reads as no move source',
              );
              source = null;
            }
            if (source && source.shapeId === shape.id && !e.ctrlKey && !e.metaKey) {
              // Move within the shape: cut (smart spacing) then insert.
              if (caret >= source.start && caret <= source.end) return;
              const cut = smartCutSpacing(
                shape.text.slice(0, source.start),
                shape.text.slice(source.end),
              );
              const insertAt = caret > source.end ? caret - (source.end - source.start) : caret;
              props.onTextChange?.(
                shape,
                smartPasteSpacing(cut.slice(0, insertAt), dropped, cut.slice(insertAt)),
              );
            } else {
              props.onTextChange?.(shape, smartPasteSpacing(before, dropped, after));
            }
          }}
          onKeyDown={(e) => {
            // Tab / Shift+Tab promote/demote the caret line in a list
            // (placeholders and text boxes alike); plain Tab inserts a
            // tab stop character when there is no list.
            if (e.key !== 'Tab' || shape.listType === 'none') return;
            e.preventDefault();
            const caret = e.currentTarget.selectionStart ?? 0;
            const lineIndex = shape.text.slice(0, caret).split('\n').length - 1;
            props.onShapePatch?.(shape, {
              listLevels: shiftListLevels(shape, [lineIndex], e.shiftKey ? -1 : 1),
            });
          }}
        />
      ) : shape.text &&
        shape.kind !== 'table' &&
        shape.kind !== 'chart' &&
        shape.kind !== 'ink' &&
        shape.kind !== 'icon' &&
        shape.kind !== 'smartart' &&
        shape.kind !== 'video' &&
        shape.kind !== 'audio' &&
        shape.kind !== 'cameo' ? (
        <div
          className="flex h-full w-full flex-col overflow-hidden whitespace-pre-wrap"
          style={{ justifyContent: justify }}
        >
          <ParagraphText
            shape={shape}
            fontScale={fontScale}
            highlightQuery={props.highlightQuery}
          />
        </div>
      ) : null}
      {shape.kind === 'line' && (
        <svg className="absolute inset-0 h-full w-full overflow-visible" aria-hidden="true">
          <defs>
            <marker
              id={`arrow-end-${shape.id}`}
              markerWidth="8"
              markerHeight="8"
              refX="6"
              refY="3"
              orient="auto"
            >
              <path
                d="M0 0 L7 3 L0 6 Z"
                fill={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
              />
            </marker>
            <marker
              id={`arrow-start-${shape.id}`}
              markerWidth="8"
              markerHeight="8"
              refX="1"
              refY="3"
              orient="auto"
            >
              <path
                d="M7 0 L0 3 L7 6 Z"
                fill={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
              />
            </marker>
          </defs>
          <line
            x1="0"
            y1="50%"
            x2="100%"
            y2="50%"
            stroke={shape.lineColor === 'transparent' ? shape.color : shape.lineColor}
            strokeWidth={shape.lineWidth}
            strokeDasharray={
              shape.dash === 'solid'
                ? undefined
                : shape.dash === 'dot' || shape.dash === 'roundDot'
                  ? '0.1 4'
                  : shape.dash === 'dashDot'
                    ? '8 3 1 3'
                    : '10 4'
            }
            strokeLinecap={shape.lineCap === 'flat' ? 'butt' : shape.lineCap}
            markerStart={shape.arrowStart !== 'none' ? `url(#arrow-start-${shape.id})` : undefined}
            markerEnd={shape.arrowEnd !== 'none' ? `url(#arrow-end-${shape.id})` : undefined}
          />
        </svg>
      )}
      {selected && interactive && !shape.locked && (
        <>
          <div
            className="absolute -top-7 left-1/2 h-3.5 w-3.5 -translate-x-1/2 cursor-grab rounded-full border-2 border-[var(--ring)] bg-background"
            role="slider"
            tabIndex={0}
            aria-label="Rotate shape"
            aria-valuenow={Math.round(shape.rotation)}
            onPointerDown={(e) => props.onPointerDown?.(e, shape, 'rotate')}
          />
          <div
            className="absolute -right-1.5 -bottom-1.5 h-3 w-3 cursor-nwse-resize rounded-sm bg-[var(--ring)]"
            onPointerDown={(e) => props.onPointerDown?.(e, shape, 'resize')}
          />
        </>
      )}
    </>
  );
  const style: CSSProperties = {
    left: pct(shape.x, props.deckWidthIn),
    top: pct(shape.y, props.deckHeightIn),
    width: pct(shape.w, props.deckWidthIn),
    height: pct(autoFitHeightIn(shape), props.deckHeightIn),
    transform: `rotate(${shape.rotation}deg) scale(${shape.flipH ? -1 : 1}, ${shape.flipV ? -1 : 1})${shapeTransform3d(shape)}`,
    ...(shape.kind === 'image' ||
    shape.kind === 'text' ||
    shape.kind === 'table' ||
    shape.kind === 'chart' ||
    shape.kind === 'icon' ||
    shape.kind === 'smartart' ||
    shape.kind === 'video' ||
    shape.kind === 'audio' ||
    shape.kind === 'cameo' ||
    shape.kind === 'ink' ||
    shape.kind === 'line'
      ? { background: 'transparent' }
      : fillCss(shape)),
    border:
      shape.lineColor !== 'transparent' && shape.kind !== 'line' && !clipPath
        ? `${shape.lineWidth}px ${shape.dash === 'dot' || shape.dash === 'roundDot' ? 'dotted' : shape.dash === 'solid' ? 'solid' : 'dashed'} ${shape.lineColor}`
        : undefined,
    borderRadius:
      shape.kind === 'ellipse' ||
      shape.geometry === 'ellipse' ||
      shape.geometry === 'flowChartConnector'
        ? '50%'
        : shape.geometry.includes('round') ||
            shape.geometry === 'flowChartTerminator' ||
            shape.geometry === 'can' ||
            shape.geometry === 'cloud' ||
            shape.geometry === 'cloudCallout' ||
            shape.geometry === 'wedgeEllipseCallout'
          ? '18% / 28%'
          : undefined,
    clipPath,
    ...(shapeEffectCss(shape) as CSSProperties),
    opacity: shape.hidden ? 0.35 : shape.opacity,
    outline: selected ? '2px solid var(--ring)' : undefined,
    cursor: interactive
      ? shape.locked
        ? 'not-allowed'
        : 'move'
      : shape.hyperlink || shape.linkKind !== 'none'
        ? 'pointer'
        : undefined,
    ...props.style,
  };
  const hasLink = Boolean(shape.hyperlink) || shape.linkKind !== 'none';
  if (!interactive && shape.hyperlink && !props.onFollowLink) {
    return (
      <a
        href={shape.hyperlink}
        target="_blank"
        rel="noreferrer"
        className="absolute block"
        style={style}
        aria-label={shape.screenTip || shape.altText || shape.text || shape.name}
        data-screen-tip={shape.screenTip || undefined}
        onClick={(e) => e.stopPropagation()}
        onMouseEnter={() => {
          if (shape.actionOn === 'hover' && shape.actionKind !== 'none')
            props.onFollowLink?.(shape);
        }}
      >
        {content}
      </a>
    );
  }
  return (
    <div
      className="absolute"
      style={style}
      role="img"
      aria-label={shape.screenTip || shape.altText || shape.name || shape.kind}
      data-screen-tip={shape.screenTip || undefined}
      onPointerDown={interactive ? (e) => props.onPointerDown?.(e, shape, 'move') : undefined}
      onDoubleClick={interactive ? () => props.onDoubleClick?.(shape) : undefined}
      onClick={(e) => {
        // Present mode: click follows. Editor: Ctrl/Cmd+click follows.
        if (!hasLink) return;
        if (!interactive || e.ctrlKey || e.metaKey) {
          e.stopPropagation();
          props.onFollowLink?.(shape);
        }
      }}
      onKeyDown={(e) => {
        if (hasLink && (e.key === 'Enter' || e.key === ' ')) {
          e.preventDefault();
          props.onFollowLink?.(shape);
        }
      }}
      tabIndex={hasLink && !interactive ? 0 : undefined}
      onMouseEnter={() => {
        if (shape.actionOn === 'hover' && shape.actionKind !== 'none') props.onFollowLink?.(shape);
      }}
    >
      {content}
    </div>
  );
}
