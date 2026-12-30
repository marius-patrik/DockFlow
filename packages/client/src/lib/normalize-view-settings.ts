import { type SlideViewSettings, slideViewSettingsSchema } from '@dockflow/plugin-slide/functions/slide-model';

export function normalizeViewSettings(input: unknown): SlideViewSettings {
  const parsed = slideViewSettingsSchema.safeParse(input ?? {});
  return parsed.success ? parsed.data : slideViewSettingsSchema.parse({});
}
