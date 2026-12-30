import {
  type SlideShowSettings,
  slideShowSettingsSchema,
} from '@dockflow/plugin-slide/functions/slide-model';

/** Slide Show engine (slice 18, §8): setup, custom shows, sequence,
 * navigation, rehearse timings, presenter model, pointer ink. */

export function normalizeShowSettings(
  raw: Partial<SlideShowSettings> | undefined,
): SlideShowSettings {
  const parsed = slideShowSettingsSchema.safeParse(raw ?? {});
  const s = parsed.success ? parsed.data : slideShowSettingsSchema.parse({});
  if (s.type === 'kiosk') s.loop = true;
  if (s.rangeTo < s.rangeFrom) s.rangeTo = s.rangeFrom;
  return s;
}
