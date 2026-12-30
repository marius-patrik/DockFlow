import type {
  BlenderAction,
  BlenderAnimationData,
  BlenderDriver,
  BlenderFCurve,
  BlenderKeyframe,
  BlenderSceneDocument,
} from '../scene-types';
import type { AnimationEvaluation } from './animation-catalogue';
import { BUILTIN_KEYING_SETS } from './animation-catalogue';
import { clamp } from './clamp';
import { ensureAction } from './ensure-action';
import { evaluateAnimation } from './evaluate-animation';
import { evaluateCurve } from './evaluate-curve';
import { finite } from './finite';
import { normalizeAnimation } from './normalize-animation';
import { normalizeCurve } from './normalize-curve';
import { objectValue } from './object-value';
import { uid } from './uid';
import { upsertKey } from './upsert-key';

export type AnimationOperator =
  | 'updateSettings'
  | 'insertKeyframe'
  | 'deleteKeys'
  | 'moveKeys'
  | 'scaleKeys'
  | 'snapKeys'
  | 'cleanKeys'
  | 'sampleKeys'
  | 'decimateKeys'
  | 'duplicateKeys'
  | 'addAction'
  | 'duplicateAction'
  | 'setActiveAction'
  | 'stashAction'
  | 'pushDownAction'
  | 'addCurve'
  | 'deleteCurve'
  | 'addModifier'
  | 'addDriver'
  | 'deleteDriver'
  | 'addNlaTrack'
  | 'addNlaStrip'
  | 'updateNlaTrack'
  | 'addMarker'
  | 'deleteMarker'
  | 'addShapeKey'
  | 'updateShapeKey'
  | 'mirrorShapeKey'
  | 'bakeAction'
  | 'addKeyingSet';

export interface AnimationOperatorOptions {
  objectId?: string | undefined;
  actionId?: string | undefined;
  curveId?: string | undefined;
  driverId?: string | undefined;
  trackId?: string | undefined;
  markerId?: string | undefined;
  shapeKeyId?: string | undefined;
  name?: string | undefined;
  frame?: number | undefined;
  amount?: number | undefined;
  keyingSetId?: string | undefined;
  dataPath?: string | undefined;
  arrayIndex?: number | undefined;
  value?: number | undefined;
  settings?: Partial<BlenderAnimationData> | undefined;
  modifierType?: string | undefined;
  driver?: Partial<BlenderDriver> | undefined;
  strip?: Record<string, unknown> | undefined;
  shapeKey?: { value?: number; mute?: boolean; pin?: boolean } | undefined;
}

export function applyAnimationOperator(
  document: BlenderSceneDocument,
  operator: AnimationOperator,
  options: AnimationOperatorOptions = {},
): { message: string; evaluation?: AnimationEvaluation } {
  const data = normalizeAnimation(document);
  const frame = finite(options.frame, data.frameStart);
  const action = () =>
    data.actions.find((entry) => entry.id === (options.actionId ?? data.activeActionId)) ??
    ensureAction(data);
  switch (operator) {
    case 'updateSettings': {
      const {
        actions: _a,
        drivers: _d,
        nlaTracks: _n,
        markers: _m,
        shapeKeys: _s,
        keyingSets: _k,
        ...rest
      } = options.settings ?? {};
      Object.assign(data, rest);
      normalizeAnimation(document);
      return { message: 'Animation settings updated' };
    }
    case 'insertKeyframe': {
      const object =
        document.objects.find((entry) => entry.id === options.objectId) ?? document.objects[0];
      if (!object) throw new Error('No object to keyframe');
      const setId = options.keyingSetId ?? data.activeKeyingSetId;
      const paths =
        BUILTIN_KEYING_SETS[setId] ??
        data.keyingSets.find((set) => set.id === setId)?.paths ??
        (BUILTIN_KEYING_SETS.locRotScale as string[]);
      const target = action();
      let inserted = 0;
      for (const path of paths) {
        if (path === 'pose') continue;
        for (let index = 0; index < 3; index += 1) {
          const dataPath = `objects.${object.id}.${path}`;
          if (
            upsertKey(
              target,
              dataPath,
              index,
              frame,
              objectValue(document, dataPath, index),
              data.autoKeyMode === 'replace' && data.autoKey,
            )
          )
            inserted += 1;
        }
      }
      return {
        message: `Inserted ${inserted} keyframes at frame ${frame}`,
        evaluation: evaluateAnimation(document, frame),
      };
    }
    case 'deleteKeys':
    case 'moveKeys':
    case 'scaleKeys':
    case 'snapKeys':
    case 'cleanKeys':
    case 'sampleKeys':
    case 'decimateKeys':
    case 'duplicateKeys': {
      const target = action();
      let touched = 0;
      for (const curve of target.curves) {
        if (options.curveId && curve.id !== options.curveId) continue;
        if (operator === 'deleteKeys') {
          const before = curve.keyframes.length;
          curve.keyframes = curve.keyframes.filter((key) => key.frame !== frame);
          touched += before - curve.keyframes.length;
        } else if (operator === 'moveKeys') {
          curve.keyframes.forEach((key) => {
            key.frame += finite(options.amount, 1);
            touched += 1;
          });
        } else if (operator === 'scaleKeys') {
          curve.keyframes.forEach((key) => {
            key.frame = frame + (key.frame - frame) * finite(options.amount, 1);
            touched += 1;
          });
        } else if (operator === 'snapKeys') {
          curve.keyframes.forEach((key) => {
            key.frame = Math.round(key.frame);
            touched += 1;
          });
        } else if (operator === 'cleanKeys') {
          const threshold = Math.abs(finite(options.amount, 0.001));
          curve.keyframes = curve.keyframes.filter(
            (key, i, all) =>
              i === 0 ||
              i === all.length - 1 ||
              Math.abs(
                key.value -
                  ((all[i - 1] as BlenderKeyframe).value + (all[i + 1] as BlenderKeyframe).value) /
                    2,
              ) > threshold,
          );
          touched += 1;
        } else if (operator === 'sampleKeys') {
          const step = Math.max(1, Math.round(finite(options.amount, 1)));
          const sampled: BlenderKeyframe[] = [];
          for (let f = data.frameStart; f <= data.frameEnd; f += step) {
            sampled.push({
              frame: f,
              value: evaluateCurve(curve, f),
              type: 'keyframe',
              interpolation: 'linear',
              easing: 'auto',
              easingMode: 'inOut',
              handleLeft: [f - 1, 0],
              handleRight: [f + 1, 0],
              handleType: 'auto',
            });
          }
          curve.keyframes = sampled;
          touched += sampled.length;
        } else if (operator === 'decimateKeys') {
          const ratio = clamp(finite(options.amount, 0.5), 0, 0.99);
          const keep = Math.max(2, Math.round(curve.keyframes.length * (1 - ratio)));
          const stride = curve.keyframes.length / keep;
          curve.keyframes = curve.keyframes.filter(
            (_, i) =>
              i === 0 ||
              i === curve.keyframes.length - 1 ||
              Math.floor(i / stride) !== Math.floor((i - 1) / stride),
          );
          touched += 1;
        } else {
          const copies = curve.keyframes
            .filter((key) => key.frame === frame)
            .map((key) => ({ ...structuredClone(key), frame: frame + finite(options.amount, 10) }));
          curve.keyframes.push(...copies);
          touched += copies.length;
        }
        normalizeCurve(curve);
      }
      return {
        message: `${operator}: ${touched} keys touched`,
        evaluation: evaluateAnimation(document, frame),
      };
    }
    case 'addAction': {
      const created: BlenderAction = {
        id: uid('action'),
        name: options.name || `Action.${data.actions.length + 1}`,
        fakeUser: false,
        stashed: false,
        slot: '',
        curves: [],
      };
      data.actions.push(created);
      data.activeActionId = created.id;
      return { message: `Action ${created.name} created` };
    }
    case 'duplicateAction': {
      const source = action();
      const copy = structuredClone(source);
      copy.id = uid('action');
      copy.name = `${source.name}.001`;
      data.actions.push(copy);
      data.activeActionId = copy.id;
      return { message: `Action duplicated as ${copy.name}` };
    }
    case 'setActiveAction':
      if (!data.actions.some((entry) => entry.id === options.actionId))
        throw new Error('Unknown action');
      data.activeActionId = options.actionId;
      return { message: 'Active action set', evaluation: evaluateAnimation(document, frame) };
    case 'stashAction':
      action().stashed = true;
      action().fakeUser = true;
      return { message: 'Action stashed (fake user)' };
    case 'pushDownAction': {
      const source = action();
      let track = data.nlaTracks.find((entry) => entry.id === options.trackId) ?? data.nlaTracks[0];
      if (!track) {
        track = {
          id: uid('track'),
          name: 'NlaTrack',
          mute: false,
          solo: false,
          lock: false,
          strips: [],
        };
        data.nlaTracks.push(track);
      }
      const frames = source.curves.flatMap((curve) => curve.keyframes.map((key) => key.frame));
      const start = frames.length ? Math.min(...frames) : data.frameStart;
      const end = frames.length ? Math.max(...frames) : data.frameEnd;
      track.strips.push({
        id: uid('strip'),
        name: source.name,
        actionId: source.id,
        start,
        end,
        actionStart: start,
        actionEnd: end,
        blend: 'replace',
        influence: 1,
        extrapolation: 'hold',
        repeat: 1,
        scale: 1,
        reverse: false,
        mute: false,
        meta: false,
      });
      return { message: `Pushed ${source.name} down to NLA track ${track.name}` };
    }
    case 'addCurve': {
      const target = action();
      const curve: BlenderFCurve = {
        id: uid('curve'),
        dataPath: options.dataPath || 'objects.cube.transform.position',
        arrayIndex: options.arrayIndex ?? 0,
        group: '',
        mute: false,
        extrapolation: 'constant',
        keyframes: [],
        modifiers: [],
      };
      target.curves.push(curve);
      upsertKey(target, curve.dataPath, curve.arrayIndex, frame, finite(options.value, 0), false);
      return { message: `Curve ${curve.dataPath}[${curve.arrayIndex}] added` };
    }
    case 'deleteCurve': {
      const target = action();
      target.curves = target.curves.filter((curve) => curve.id !== options.curveId);
      return { message: 'Curve deleted' };
    }
    case 'addModifier': {
      const curve =
        action().curves.find((entry) => entry.id === options.curveId) ?? action().curves[0];
      if (!curve) throw new Error('No curve for modifier');
      const type = (options.modifierType ?? 'noise') as BlenderFCurve['modifiers'][number]['type'];
      const params =
        type === 'noise'
          ? [0.1, 0.1, 0, 1]
          : type === 'generator'
            ? [0, 0.01]
            : type === 'limits'
              ? [0, 0, -1, 1]
              : type === 'stepped'
                ? [2, 0]
                : [1, 0];
      curve.modifiers.push({
        id: uid('modifier'),
        type,
        mute: false,
        params,
        mode: type === 'builtIn' ? 'sine' : '',
      });
      return { message: `${type} modifier added`, evaluation: evaluateAnimation(document, frame) };
    }
    case 'addDriver': {
      const driver: BlenderDriver = {
        id: uid('driver'),
        dataPath: options.dataPath || options.driver?.dataPath || 'objects.cube.transform.position',
        arrayIndex: options.arrayIndex ?? options.driver?.arrayIndex ?? 1,
        type: options.driver?.type ?? 'scripted',
        expression: options.driver?.expression ?? 'frame / 24',
        variables: options.driver?.variables ?? [],
        mute: false,
      };
      data.drivers.push(driver);
      return { message: 'Driver added', evaluation: evaluateAnimation(document, frame) };
    }
    case 'deleteDriver':
      data.drivers = data.drivers.filter((driver) => driver.id !== options.driverId);
      return { message: 'Driver deleted' };
    case 'addNlaTrack': {
      const track = {
        id: uid('track'),
        name: options.name || `NlaTrack.${data.nlaTracks.length + 1}`,
        mute: false,
        solo: false,
        lock: false,
        strips: [],
      };
      data.nlaTracks.push(track);
      return { message: `NLA track ${track.name} added` };
    }
    case 'addNlaStrip': {
      const track =
        data.nlaTracks.find((entry) => entry.id === options.trackId) ?? data.nlaTracks[0];
      if (!track) throw new Error('No NLA track');
      const source = action();
      track.strips.push({
        id: uid('strip'),
        name: options.name || source.name,
        actionId: source.id,
        start: frame,
        end: frame + 24,
        actionStart: data.frameStart,
        actionEnd: data.frameEnd,
        blend: 'replace',
        influence: 1,
        extrapolation: 'hold',
        repeat: 1,
        scale: 1,
        reverse: false,
        mute: false,
        meta: false,
        ...(options.strip as object),
      } as never);
      normalizeAnimation(document);
      return { message: 'NLA strip added', evaluation: evaluateAnimation(document, frame) };
    }
    case 'updateNlaTrack': {
      const track = data.nlaTracks.find((entry) => entry.id === options.trackId);
      if (!track) throw new Error('Unknown NLA track');
      if (options.name === 'mute') track.mute = !track.mute;
      else if (options.name === 'solo') track.solo = !track.solo;
      else if (options.name === 'lock') track.lock = !track.lock;
      return {
        message: `Track ${track.name} updated`,
        evaluation: evaluateAnimation(document, frame),
      };
    }
    case 'addMarker': {
      data.markers.push({
        id: uid('marker'),
        name: options.name || `Marker ${data.markers.length + 1}`,
        frame: Math.round(frame),
        ...(options.objectId ? { cameraObjectId: options.objectId } : {}),
      });
      normalizeAnimation(document);
      return { message: 'Marker added' };
    }
    case 'deleteMarker':
      data.markers = data.markers.filter((marker) => marker.id !== options.markerId);
      return { message: 'Marker deleted' };
    case 'addShapeKey': {
      const object =
        document.objects.find((entry) => entry.id === options.objectId) ?? document.objects[0];
      if (!object) throw new Error('No object for shape key');
      const basis = !data.shapeKeys.some((key) => key.objectId === object.id);
      data.shapeKeys.push({
        id: uid('shape'),
        name: options.name || (basis ? 'Basis' : `Key ${data.shapeKeys.length}`),
        objectId: object.id,
        value: 0,
        mute: false,
        pin: false,
        relative: true,
        offsets: [],
      });
      return { message: 'Shape key added' };
    }
    case 'updateShapeKey': {
      const key = data.shapeKeys.find((entry) => entry.id === options.shapeKeyId);
      if (!key) throw new Error('Unknown shape key');
      if (options.shapeKey?.value !== undefined) key.value = clamp(options.shapeKey.value, 0, 1);
      if (options.shapeKey?.mute !== undefined) key.mute = options.shapeKey.mute;
      if (options.shapeKey?.pin !== undefined) key.pin = options.shapeKey.pin;
      return { message: `Shape key ${key.name} = ${key.value}` };
    }
    case 'mirrorShapeKey': {
      const key = data.shapeKeys.find((entry) => entry.id === options.shapeKeyId);
      if (!key) throw new Error('Unknown shape key');
      const mirrored = structuredClone(key);
      mirrored.id = uid('shape');
      mirrored.name = key.name.endsWith('.L')
        ? `${key.name.slice(0, -2)}.R`
        : key.name.endsWith('.R')
          ? `${key.name.slice(0, -2)}.L`
          : `${key.name}.mirror`;
      mirrored.offsets = key.offsets.map(([x, y, z]) => [-x, y, z] as [number, number, number]);
      data.shapeKeys.push(mirrored);
      return { message: `Shape key mirrored as ${mirrored.name}` };
    }
    case 'bakeAction': {
      const step = Math.max(1, Math.round(finite(options.amount, 1)));
      const baked: BlenderAction = {
        id: uid('action'),
        name: options.name || 'BakedAction',
        fakeUser: true,
        stashed: false,
        slot: '',
        curves: [],
      };
      const paths = new Set<string>();
      for (const entry of data.actions)
        for (const curve of entry.curves) paths.add(`${curve.dataPath}|${curve.arrayIndex}`);
      for (const driver of data.drivers) paths.add(`${driver.dataPath}|${driver.arrayIndex}`);
      for (const path of paths) {
        const [dataPath, index] = path.split('|');
        for (let f = data.frameStart; f <= data.frameEnd; f += step) {
          const evaluation = evaluateAnimation(document, f);
          upsertKey(
            baked,
            dataPath as string,
            Number(index),
            f,
            evaluation.values[`${dataPath}[${index}]`] ?? 0,
            false,
          );
        }
      }
      data.actions.push(baked);
      return { message: `Baked ${baked.curves.length} curves every ${step} frame(s)` };
    }
    case 'addKeyingSet': {
      const set = {
        id: uid('keying'),
        name: options.name || 'Keying Set',
        paths: options.dataPath ? [options.dataPath] : ['transform.position'],
      };
      data.keyingSets.push(set);
      data.activeKeyingSetId = set.id;
      return { message: `Keying set ${set.name} added` };
    }
  }
}
