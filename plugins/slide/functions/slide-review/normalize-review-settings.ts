import { type SlideReviewSettings, slideReviewSettingsSchema } from '../slide-model';

export function normalizeReviewSettings(
  raw: Partial<SlideReviewSettings> | undefined,
): SlideReviewSettings {
  const parsed = slideReviewSettingsSchema.safeParse(raw ?? {});
  return parsed.success ? parsed.data : slideReviewSettingsSchema.parse({});
}
