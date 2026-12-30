import {
  type SlideRecordSettings,
  slideRecordSettingsSchema,
} from '@dockflow/plugin-slide/functions/slide-model';

/** Record engine (slice 19, §9): narration, timings, ink, captions,
 * teleprompter, session state machine, video export plan. Pure. */

export function normalizeRecordSettings(
  raw: Partial<SlideRecordSettings> | undefined,
): SlideRecordSettings {
  const parsed = slideRecordSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : slideRecordSettingsSchema.parse({});
}
