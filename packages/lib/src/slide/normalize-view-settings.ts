import { type SlideViewSettings, slideViewSettingsSchema } from '@dockflow/lib/slide/slide-model';

export function normalizeViewSettings(input: unknown): SlideViewSettings {
  const parsed = slideViewSettingsSchema.safeParse(input ?? {});
  return parsed.success ? parsed.data : slideViewSettingsSchema.parse({});
}
