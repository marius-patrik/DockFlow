import { useId } from 'react';
import { ColorPicker } from '@/components/ColorPicker';
import { Input } from '@/components/ui/input';
import {
  cameraFieldOfView,
  defaultCamera,
  defaultEmpty,
  defaultLight,
  defaultSpeaker,
  lightIlluminanceAt,
  speakerGainAt,
} from '@/lib/blender/scene-objects';
import type {
  BlenderCamera,
  BlenderEmpty,
  BlenderLight,
  BlenderObject,
  BlenderSpeaker,
} from '@/lib/blender/scene-types';

/** Empty/light/camera/speaker properties (slice 12). Mutations go
 * through the server procedures (the same API agents use over MCP);
 * derived readouts (FOV, illuminance, gain) come from the shared
 * pure engine so panel and server statistics agree. */

function NumberField(props: {
  label: string;
  value: number;
  step?: string | undefined;
  onChange: (value: number) => void;
}) {
  const id = useId();
  return (
    <label htmlFor={id} className="block text-xs text-muted-foreground">
      {props.label}
      <Input
        id={id}
        type="number"
        step={props.step ?? '0.05'}
        value={Number(props.value.toFixed(4))}
        onChange={(e) => props.onChange(Number(e.target.value) || 0)}
      />
    </label>
  );
}

function SelectField<T extends string>(props: {
  label: string;
  value: T;
  options: Array<[T, string]>;
  onChange: (value: T) => void;
}) {
  return (
    <label className="block text-xs text-muted-foreground">
      {props.label}
      <select
        className="h-9 w-full rounded-md border border-input bg-background px-2 text-sm"
        value={props.value}
        onChange={(e) => props.onChange(e.target.value as T)}
      >
        {props.options.map(([value, label]) => (
          <option key={value} value={value}>
            {label}
          </option>
        ))}
      </select>
    </label>
  );
}

function CheckField(props: {
  label: string;
  checked: boolean;
  onChange: (checked: boolean) => void;
}) {
  return (
    <label className="flex items-center gap-2 text-xs text-muted-foreground">
      <input
        type="checkbox"
        checked={props.checked}
        onChange={(e) => props.onChange(e.target.checked)}
      />
      {props.label}
    </label>
  );
}

const toDegrees = (radians: number) => (radians * 180) / Math.PI;
const toRadians = (degrees: number) => (degrees * Math.PI) / 180;

interface Props {
  object: BlenderObject;
  onUpdateEmpty: (empty: BlenderEmpty) => void;
  onUpdateLight: (light: BlenderLight) => void;
  onUpdateCamera: (camera: BlenderCamera) => void;
  onUpdateSpeaker: (speaker: BlenderSpeaker) => void;
}

export function SceneObjectProperties({
  object,
  onUpdateEmpty,
  onUpdateLight,
  onUpdateCamera,
  onUpdateSpeaker,
}: Props) {
  if (object.kind === 'empty') {
    const empty = object.empty ?? defaultEmpty();
    const set = (patch: Partial<BlenderEmpty>) => onUpdateEmpty({ ...empty, ...patch });
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">Empty</p>
        <div className="grid grid-cols-2 gap-1">
          <SelectField
            label="Display type"
            value={empty.displayType}
            options={[
              ['plainAxes', 'Plain Axes'],
              ['arrows', 'Arrows'],
              ['singleArrow', 'Single Arrow'],
              ['circle', 'Circle'],
              ['cube', 'Cube'],
              ['sphere', 'Sphere'],
              ['cone', 'Cone'],
              ['image', 'Image'],
            ]}
            onChange={(displayType) => set({ displayType })}
          />
          <NumberField
            label="Display size"
            value={empty.displaySize}
            onChange={(displaySize) => set({ displaySize })}
          />
        </div>
        {empty.displayType === 'image' && (
          <>
            <div className="grid grid-cols-3 gap-1">
              <NumberField
                label="Opacity"
                step="0.05"
                value={empty.imageOpacity}
                onChange={(imageOpacity) => set({ imageOpacity })}
              />
              <NumberField
                label="Offset X"
                value={empty.imageOffset[0]}
                onChange={(x) => set({ imageOffset: [x, empty.imageOffset[1]] })}
              />
              <NumberField
                label="Offset Y"
                value={empty.imageOffset[1]}
                onChange={(y) => set({ imageOffset: [empty.imageOffset[0], y] })}
              />
            </div>
            <SelectField
              label="Depth"
              value={empty.imageDepth}
              options={[
                ['default', 'Default'],
                ['front', 'Front'],
                ['back', 'Back'],
              ]}
              onChange={(imageDepth) => set({ imageDepth })}
            />
            <CheckField
              label="Show in orthographic"
              checked={empty.showInOrthographic}
              onChange={(showInOrthographic) => set({ showInOrthographic })}
            />
            <CheckField
              label="Show in perspective"
              checked={empty.showInPerspective}
              onChange={(showInPerspective) => set({ showInPerspective })}
            />
            <CheckField
              label="Show in side views"
              checked={empty.showInSideViews}
              onChange={(showInSideViews) => set({ showInSideViews })}
            />
            <p className="text-xs text-muted-foreground">
              {empty.imageAssetId
                ? `Image asset ${empty.imageAssetId}`
                : 'No image asset set (set imageAssetId via MCP or import).'}
            </p>
          </>
        )}
      </div>
    );
  }
  if (object.kind === 'light') {
    const light = object.light ?? defaultLight();
    const set = (patch: Partial<BlenderLight>) => onUpdateLight({ ...light, ...patch });
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          Light · {lightIlluminanceAt(light, 1).toFixed(2)} at 1 m ·{' '}
          {lightIlluminanceAt(light, 5).toFixed(2)} at 5 m
        </p>
        <div className="grid grid-cols-2 gap-1">
          <SelectField
            label="Type"
            value={light.type}
            options={[
              ['point', 'Point'],
              ['sun', 'Sun'],
              ['spot', 'Spot'],
              ['area', 'Area'],
            ]}
            onChange={(type) => set({ type })}
          />
          <NumberField
            label={light.type === 'sun' ? 'Strength' : 'Power (W)'}
            step="10"
            value={light.energy}
            onChange={(energy) => set({ energy })}
          />
        </div>
        <ColorPicker
          label="Light colour"
          value={light.color}
          onChange={(color) => {
            if (/^#[0-9a-fA-F]{6}$/.test(color)) set({ color });
          }}
        />
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label={light.type === 'area' ? 'Size X' : 'Radius'}
            value={light.radius}
            onChange={(radius) => set({ radius })}
          />
          <NumberField
            label="Specular"
            value={light.specularFactor}
            onChange={(specularFactor) => set({ specularFactor })}
          />
        </div>
        {light.type === 'spot' && (
          <div className="grid grid-cols-2 gap-1">
            <NumberField
              label="Spot size °"
              step="1"
              value={toDegrees(light.spotSize)}
              onChange={(degrees) => set({ spotSize: toRadians(degrees) })}
            />
            <NumberField
              label="Spot blend"
              value={light.spotBlend}
              onChange={(spotBlend) => set({ spotBlend })}
            />
          </div>
        )}
        {light.type === 'area' && (
          <div className="grid grid-cols-2 gap-1">
            <SelectField
              label="Shape"
              value={light.shape}
              options={[
                ['square', 'Square'],
                ['rectangle', 'Rectangle'],
                ['disk', 'Disk'],
                ['ellipse', 'Ellipse'],
              ]}
              onChange={(shape) => set({ shape })}
            />
            <NumberField label="Size Y" value={light.sizeY} onChange={(sizeY) => set({ sizeY })} />
          </div>
        )}
        <CheckField label="Shadow" checked={light.shadow} onChange={(shadow) => set({ shadow })} />
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Shadow radius"
            value={light.shadowRadius}
            onChange={(shadowRadius) => set({ shadowRadius })}
          />
          <NumberField
            label="Cutoff distance"
            step="0.5"
            value={light.cutoffDistance}
            onChange={(cutoffDistance) =>
              set({ cutoffDistance, useCustomDistance: cutoffDistance > 0 })
            }
          />
        </div>
      </div>
    );
  }
  if (object.kind === 'camera') {
    const camera = object.camera ?? defaultCamera();
    const set = (patch: Partial<BlenderCamera>) => onUpdateCamera({ ...camera, ...patch });
    const fov = cameraFieldOfView(camera);
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          Camera · FOV {toDegrees(fov.horizontal).toFixed(1)}° ×{' '}
          {toDegrees(fov.vertical).toFixed(1)}°
        </p>
        <div className="grid grid-cols-2 gap-1">
          <SelectField
            label="Type"
            value={camera.type}
            options={[
              ['perspective', 'Perspective'],
              ['orthographic', 'Orthographic'],
            ]}
            onChange={(type) => set({ type })}
          />
          {camera.type === 'perspective' ? (
            <NumberField
              label="Focal length (mm)"
              step="1"
              value={camera.focalLength}
              onChange={(focalLength) => set({ focalLength })}
            />
          ) : (
            <NumberField
              label="Ortho scale"
              value={camera.orthoScale}
              onChange={(orthoScale) => set({ orthoScale })}
            />
          )}
        </div>
        <div className="grid grid-cols-3 gap-1">
          <NumberField
            label="Sensor W"
            step="1"
            value={camera.sensorWidth}
            onChange={(sensorWidth) => set({ sensorWidth })}
          />
          <NumberField
            label="Sensor H"
            step="1"
            value={camera.sensorHeight}
            onChange={(sensorHeight) => set({ sensorHeight })}
          />
          <SelectField
            label="Sensor fit"
            value={camera.sensorFit}
            options={[
              ['horizontal', 'Horizontal'],
              ['vertical', 'Vertical'],
              ['auto', 'Auto'],
            ]}
            onChange={(sensorFit) => set({ sensorFit })}
          />
        </div>
        <div className="grid grid-cols-4 gap-1">
          <NumberField
            label="Shift X"
            value={camera.shiftX}
            onChange={(shiftX) => set({ shiftX })}
          />
          <NumberField
            label="Shift Y"
            value={camera.shiftY}
            onChange={(shiftY) => set({ shiftY })}
          />
          <NumberField
            label="Clip start"
            value={camera.clipStart}
            onChange={(clipStart) => set({ clipStart })}
          />
          <NumberField
            label="Clip end"
            step="10"
            value={camera.clipEnd}
            onChange={(clipEnd) => set({ clipEnd })}
          />
        </div>
        <CheckField
          label="Depth of field"
          checked={camera.useDepthOfField}
          onChange={(useDepthOfField) => set({ useDepthOfField })}
        />
        {camera.useDepthOfField && (
          <div className="grid grid-cols-3 gap-1">
            <NumberField
              label="Focus distance"
              value={camera.focusDistance}
              onChange={(focusDistance) => set({ focusDistance })}
            />
            <NumberField label="F-stop" value={camera.fStop} onChange={(fStop) => set({ fStop })} />
            <NumberField
              label="Blades"
              step="1"
              value={camera.apertureBlades}
              onChange={(apertureBlades) => set({ apertureBlades: Math.round(apertureBlades) })}
            />
          </div>
        )}
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Passepartout"
            value={camera.passepartoutAlpha}
            onChange={(passepartoutAlpha) => set({ passepartoutAlpha })}
          />
          <CheckField
            label="Safe areas"
            checked={camera.showSafeAreas}
            onChange={(showSafeAreas) => set({ showSafeAreas })}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {camera.backgroundImages.length} background image(s)
        </p>
      </div>
    );
  }
  if (object.kind === 'speaker') {
    const speaker = object.speaker ?? defaultSpeaker();
    const set = (patch: Partial<BlenderSpeaker>) => onUpdateSpeaker({ ...speaker, ...patch });
    return (
      <div className="space-y-2">
        <p className="text-xs font-medium text-muted-foreground">
          Speaker · gain {speakerGainAt(speaker, 1).toFixed(2)} at 1 m ·{' '}
          {speakerGainAt(speaker, 5).toFixed(2)} at 5 m
        </p>
        <div className="grid grid-cols-2 gap-1">
          <NumberField
            label="Volume"
            value={speaker.volume}
            onChange={(volume) => set({ volume })}
          />
          <NumberField label="Pitch" value={speaker.pitch} onChange={(pitch) => set({ pitch })} />
        </div>
        <CheckField label="Muted" checked={speaker.muted} onChange={(muted) => set({ muted })} />
        <div className="grid grid-cols-2 gap-1">
          <SelectField
            label="Distance model"
            value={speaker.distanceModel}
            options={[
              ['inverse', 'Inverse'],
              ['linear', 'Linear'],
              ['exponential', 'Exponential'],
            ]}
            onChange={(distanceModel) => set({ distanceModel })}
          />
          <NumberField
            label="Attenuation"
            value={speaker.attenuation}
            onChange={(attenuation) => set({ attenuation })}
          />
          <NumberField
            label="Reference distance"
            value={speaker.distanceReference}
            onChange={(distanceReference) => set({ distanceReference })}
          />
          <NumberField
            label="Maximum distance"
            step="1"
            value={speaker.distanceMaximum}
            onChange={(distanceMaximum) => set({ distanceMaximum })}
          />
        </div>
        <div className="grid grid-cols-3 gap-1">
          <NumberField
            label="Cone inner °"
            step="5"
            value={toDegrees(speaker.coneInnerAngle)}
            onChange={(degrees) => set({ coneInnerAngle: toRadians(degrees) })}
          />
          <NumberField
            label="Cone outer °"
            step="5"
            value={toDegrees(speaker.coneOuterAngle)}
            onChange={(degrees) => set({ coneOuterAngle: toRadians(degrees) })}
          />
          <NumberField
            label="Outer volume"
            value={speaker.coneOuterVolume}
            onChange={(coneOuterVolume) => set({ coneOuterVolume })}
          />
        </div>
        <p className="text-xs text-muted-foreground">
          {speaker.soundAssetId
            ? `Sound asset ${speaker.soundAssetId}`
            : 'No sound asset set (set soundAssetId via MCP or import).'}
        </p>
      </div>
    );
  }
  return null;
}
