import type {
  SocialPreviewCandidate,
  SocialPreviewUploadPlan,
} from '@dockflow/lib/github-discovery';
import { socialPreviewSettingsUrl } from './social-preview-settings-url';
import { validateSocialPreviewImage } from './validate-social-preview-image';

/**
 * Prepared, fail-closed upload handoff: validation verdict plus the
 * exact web steps. `validation.ok === false` means do not upload yet.
 */
export function socialPreviewUploadPlan(
  owner: string,
  repo: string,
  candidate?: SocialPreviewCandidate,
  hostname = 'github.com',
): SocialPreviewUploadPlan {
  const settingsUrl = socialPreviewSettingsUrl(owner, repo, hostname);
  return {
    uploadSupportedViaApi: false,
    reason:
      'GitHub exposes no REST or GraphQL API to upload a custom social-preview image; upload is web-settings only.',
    settingsUrl,
    validation: candidate ? validateSocialPreviewImage(candidate) : null,
    steps: [
      `Open ${settingsUrl}`,
      'Under "Social preview", click Edit, then "Upload an image...".',
      'Pick the validated PNG/JPG/GIF file (under 1 MB, ideally 1280x640).',
      'To remove a custom image instead, use "Remove image" in the same section.',
    ],
  };
}
