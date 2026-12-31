import { defaultStrip } from './default-strip';
import { evaluateSequencer } from './evaluate-sequencer';
import { mergePatch } from './merge-patch';
import { normalizeSequencer } from './normalize-sequencer';
import { requireStrip } from './require-strip';
import type { BlenderSceneDocument } from './scene-types';
import { SEQUENCER_CATALOGUE, type SequencerEvaluation, type SequencerOperator } from './sequencer';
import { sequencerPlan } from './sequencer-plan';
import { snapFrame } from './snap-frame';
import { sourceFrameAt } from './source-frame-at';
import { stripEnd } from './strip-end';

/** Video Sequencer operators (slice 34, §16): strip editing,
 * transitions/effects/modifiers, meta grouping, markers, multicam
 * and clipboard over the sequencer.ts model. Pure + shared. */

const clamp = (value: unknown, min: number, max: number, fallback: number): number => {
  const n = typeof value === 'number' && Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, n));
};
const int = (value: unknown, min: number, max: number, fallback: number): number =>
  Math.round(clamp(value, min, max, fallback));
const str = (value: unknown, fallback: string, max = 500): string =>
  typeof value === 'string' && value.length > 0 ? value.slice(0, max) : fallback;
const oneOf = <T extends string>(value: unknown, allowed: readonly T[], fallback: T): T =>
  typeof value === 'string' && (allowed as readonly string[]).includes(value)
    ? (value as T)
    : fallback;
const obj = (value: unknown): Record<string, unknown> =>
  value && typeof value === 'object' && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : {};
let counter = 0;
const uid = (prefix: string): string => `${prefix}-${Date.now().toString(36)}-op${++counter}`;

export interface SequencerOperatorOptions {
  stripId?: string | undefined;
  stripType?: string | undefined;
  effectType?: string | undefined;
  modifierType?: string | undefined;
  modifierId?: string | undefined;
  markerId?: string | undefined;
  name?: string | undefined;
  frame?: number | undefined;
  amount?: number | undefined;
  channel?: number | undefined;
  settings?: Record<string, unknown> | undefined;
  strip?: Record<string, unknown> | undefined;
}

export function applySequencerOperator(
  document: BlenderSceneDocument,
  operator: SequencerOperator,
  options: SequencerOperatorOptions = {},
): { message: string; evaluation: SequencerEvaluation; plan: ReturnType<typeof sequencerPlan> } {
  const sequencer = normalizeSequencer(document);
  let message: string = operator;
  const strip = () => requireStrip(sequencer, options.stripId);
  switch (operator) {
    case 'updateSettings': {
      mergePatch(sequencer as unknown as Record<string, unknown>, obj(options.settings));
      message = 'Sequencer settings updated';
      break;
    }
    case 'addStrip': {
      const type = oneOf(options.stripType, SEQUENCER_CATALOGUE.stripTypes, 'colour');
      const start =
        options.frame ??
        Math.max(sequencer.frameStart, ...sequencer.strips.map((s) => stripEnd(s) + 1));
      const created = defaultStrip(type, {
        ...(options.name !== undefined ? { name: options.name } : {}),
        startFrame: int(start, -100000, 1000000, sequencer.frameStart),
        channel: int(options.channel, 1, 128, type === 'sound' ? 1 : 2),
      });
      if (options.strip) {
        mergePatch(created as unknown as Record<string, unknown>, options.strip);
        created.id = uid('strip');
      }
      sequencer.strips.push(created);
      sequencer.activeStripId = created.id;
      message = `Added ${type} strip ${created.name}`;
      break;
    }
    case 'removeStrip': {
      const target = strip();
      if (target.locked) throw new Error(`Strip ${target.name} is locked`);
      sequencer.strips = sequencer.strips.filter((s) => s.id !== target.id);
      sequencer.activeStripId = sequencer.strips[0]?.id ?? '';
      message = `Removed strip ${target.name}`;
      break;
    }
    case 'duplicateStrip': {
      const target = strip();
      const copy = structuredClone(target);
      copy.id = uid('strip');
      copy.name = `${target.name} copy`;
      copy.startFrame = stripEnd(target) + 1;
      sequencer.strips.push(copy);
      sequencer.activeStripId = copy.id;
      message = `Duplicated strip ${target.name}`;
      break;
    }
    case 'splitStrip': {
      const target = strip();
      if (target.locked) throw new Error(`Strip ${target.name} is locked`);
      const at = int(options.frame, -100000, 1000000, sequencer.currentFrame);
      if (at <= target.startFrame || at > stripEnd(target)) {
        throw new Error(`Split frame ${at} is outside strip ${target.name}`);
      }
      const hard = options.amount === 1;
      const right = structuredClone(target);
      right.id = uid('strip');
      right.name = `${target.name} (2)`;
      right.startFrame = at;
      right.durationFrames = stripEnd(target) - at + 1;
      right.sourceStartFrame = sourceFrameAt(target, at);
      if (!hard) right.fadeInFrames = Math.max(right.fadeInFrames, 1);
      target.durationFrames = at - target.startFrame;
      if (!hard) target.fadeOutFrames = Math.max(target.fadeOutFrames, 1);
      sequencer.strips.push(right);
      sequencer.activeStripId = right.id;
      message = `${hard ? 'Hard' : 'Soft'} cut ${target.name} at frame ${at}`;
      break;
    }
    case 'slipStrip': {
      const target = strip();
      target.sourceStartFrame += int(options.amount, -100000, 100000, 1);
      message = `Slipped ${target.name} source to ${target.sourceStartFrame}`;
      break;
    }
    case 'slideStrip': {
      const target = strip();
      target.startFrame += int(options.amount, -100000, 100000, 1);
      message = `Slid ${target.name} to frame ${target.startFrame}`;
      break;
    }
    case 'moveStrip': {
      const target = strip();
      if (options.frame !== undefined) target.startFrame = snapFrame(document, options.frame);
      if (options.channel !== undefined)
        target.channel = int(options.channel, 1, 128, target.channel);
      message = `Moved ${target.name} to channel ${target.channel} frame ${target.startFrame}`;
      break;
    }
    case 'renameStrip': {
      const target = strip();
      target.name = str(options.name, target.name, 200);
      message = `Renamed strip to ${target.name}`;
      break;
    }
    case 'toggleLock': {
      const target = strip();
      target.locked = !target.locked;
      message = `${target.name} ${target.locked ? 'locked' : 'unlocked'}`;
      break;
    }
    case 'toggleMute': {
      const target = strip();
      target.muted = !target.muted;
      message = `${target.name} ${target.muted ? 'muted' : 'unmuted'}`;
      break;
    }
    case 'selectStrip': {
      const target = strip();
      if (sequencer.selectionMode === 'single') {
        for (const entry of sequencer.strips) entry.selected = entry.id === target.id;
      } else if (sequencer.selectionMode === 'channel') {
        for (const entry of sequencer.strips) entry.selected = entry.channel === target.channel;
      } else {
        target.selected = !target.selected;
      }
      sequencer.activeStripId = target.id;
      message = `Selected ${target.name}`;
      break;
    }
    case 'setSpeed': {
      const target = strip();
      target.speed = clamp(options.amount, 0.01, 100, 1);
      message = `${target.name} speed ${target.speed}x`;
      break;
    }
    case 'toggleReverse': {
      const target = strip();
      target.reverse = !target.reverse;
      message = `${target.name} ${target.reverse ? 'reversed' : 'forward'}`;
      break;
    }
    case 'freezeFrame': {
      const target = strip();
      target.freezeFrame =
        options.frame === undefined || options.frame < 0
          ? -1
          : sourceFrameAt(target, options.frame);
      message =
        target.freezeFrame >= 0
          ? `${target.name} frozen at source frame ${target.freezeFrame}`
          : `${target.name} freeze cleared`;
      break;
    }
    case 'addRetimingKey': {
      const target = strip();
      const at = int(options.frame, -100000, 1000000, sequencer.currentFrame);
      target.retimingKeys.push({
        frame: at - target.startFrame,
        sourceFrame: int(options.amount, -100000, 1000000, sourceFrameAt(target, at)),
      });
      target.retimingKeys.sort((a, b) => a.frame - b.frame);
      message = `Retiming key on ${target.name} at frame ${at}`;
      break;
    }
    case 'addTransition': {
      const target = strip();
      const frames = int(options.amount, 1, 100000, 12);
      target.fadeInFrames = frames;
      const previous = sequencer.strips
        .filter(
          (s) =>
            s.id !== target.id && s.channel === target.channel && stripEnd(s) < target.startFrame,
        )
        .sort((a, b) => stripEnd(b) - stripEnd(a))[0];
      if (previous) previous.fadeOutFrames = frames;
      message = `Crossfade ${frames} frames into ${target.name}`;
      break;
    }
    case 'addEffect': {
      const type = oneOf(options.effectType, SEQUENCER_CATALOGUE.effectTypes, 'crossfade');
      const target = sequencer.strips.length > 0 ? strip() : undefined;
      const created = defaultStrip('effect', {
        name: `${type} effect`,
        channel: (target?.channel ?? 2) + 1,
        startFrame: target?.startFrame ?? sequencer.currentFrame,
        durationFrames: target?.durationFrames ?? 48,
      });
      created.effect = { type, inputStripIds: target ? [target.id] : [], params: {} };
      sequencer.strips.push(created);
      sequencer.activeStripId = created.id;
      message = `Added ${type} effect strip`;
      break;
    }
    case 'addModifier': {
      const target = strip();
      const type = oneOf(options.modifierType, SEQUENCER_CATALOGUE.modifierTypes, 'colourBalance');
      target.modifiers.push({
        id: uid('modifier'),
        type,
        enabled: true,
        params: {},
        maskStripId: '',
      });
      message = `Added ${type} modifier to ${target.name}`;
      break;
    }
    case 'removeModifier': {
      const target = strip();
      target.modifiers = options.modifierId
        ? target.modifiers.filter((m) => m.id !== options.modifierId)
        : target.modifiers.slice(0, -1);
      message = `Removed modifier from ${target.name}`;
      break;
    }
    case 'groupMeta': {
      const selected = sequencer.strips.filter((s) => s.selected);
      const children = selected.length > 0 ? selected : [strip()];
      const meta = defaultStrip('meta', {
        name: options.name ?? 'Meta strip',
        channel: Math.max(...children.map((s) => s.channel)) + 1,
        startFrame: Math.min(...children.map((s) => s.startFrame)),
        durationFrames:
          Math.max(...children.map((s) => stripEnd(s))) -
          Math.min(...children.map((s) => s.startFrame)) +
          1,
      });
      meta.metaChildIds = children.map((s) => s.id);
      sequencer.strips.push(meta);
      sequencer.activeStripId = meta.id;
      message = `Grouped ${children.length} strips into ${meta.name}`;
      break;
    }
    case 'ungroupMeta': {
      const target = strip();
      if (target.type !== 'meta') throw new Error(`${target.name} is not a meta strip`);
      sequencer.strips = sequencer.strips.filter((s) => s.id !== target.id);
      sequencer.activeStripId = target.metaChildIds[0] ?? sequencer.strips[0]?.id ?? '';
      message = `Ungrouped ${target.name} (${target.metaChildIds.length} children kept)`;
      break;
    }
    case 'addMarker': {
      const marker = {
        id: uid('marker'),
        name: str(options.name, 'Marker', 200),
        frame: int(options.frame, -100000, 1000000, sequencer.currentFrame),
        camera: '',
      };
      sequencer.markers.push(marker);
      sequencer.markers.sort((a, b) => a.frame - b.frame);
      message = `Marker ${marker.name} at frame ${marker.frame}`;
      break;
    }
    case 'removeMarker': {
      sequencer.markers = options.markerId
        ? sequencer.markers.filter((m) => m.id !== options.markerId)
        : sequencer.markers.slice(0, -1);
      message = 'Marker removed';
      break;
    }
    case 'setPreviewRange': {
      sequencer.previewRange = {
        enabled: true,
        start: int(options.frame, -100000, 1000000, sequencer.frameStart),
        end: int(options.amount, -100000, 1000000, sequencer.frameEnd),
      };
      message = `Preview range ${sequencer.previewRange.start}-${sequencer.previewRange.end}`;
      break;
    }
    case 'setCurrentFrame': {
      sequencer.currentFrame = snapFrame(
        document,
        int(options.frame, -100000, 1000000, sequencer.currentFrame),
      );
      message = `Current frame ${sequencer.currentFrame}`;
      break;
    }
    case 'multicamSelect': {
      const target = strip();
      for (const entry of sequencer.strips) {
        if (entry.type === 'movie' || entry.type === 'scene') entry.muted = entry.id !== target.id;
      }
      sequencer.activeStripId = target.id;
      message = `Multicam source ${target.name}`;
      break;
    }
    case 'copyStrip': {
      const target = strip();
      sequencer.clipboard = [structuredClone(target)];
      message = `Copied ${target.name}`;
      break;
    }
    case 'pasteStrip': {
      const source = sequencer.clipboard[0];
      if (!source) throw new Error('Clipboard is empty');
      const copy = structuredClone(source);
      copy.id = uid('strip');
      copy.startFrame = int(options.frame, -100000, 1000000, sequencer.currentFrame);
      sequencer.strips.push(copy);
      sequencer.activeStripId = copy.id;
      message = `Pasted ${copy.name} at frame ${copy.startFrame}`;
      break;
    }
    case 'updateStrip': {
      const target = strip();
      mergePatch(target as unknown as Record<string, unknown>, obj(options.strip));
      message = `Updated strip ${target.name}`;
      break;
    }
  }
  const normalized = normalizeSequencer(document);
  return {
    message,
    evaluation: evaluateSequencer(document, normalized.currentFrame),
    plan: sequencerPlan(document),
  };
}
