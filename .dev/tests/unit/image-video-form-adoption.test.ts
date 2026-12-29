import { describe, expect, test } from 'bun:test';
import { validateRequiredText } from '../../../packages/client/src/lib/form-errors/validate-required-text';
import { subtitleProviderErrors } from '../../../packages/client/src/lib/subtitle-provider-errors';
import { subtitleSearchErrors } from '../../../packages/client/src/lib/subtitle-search-errors';

describe('image + video form adoption', () => {
  test('image required fields submit with values', () => {
    const fields = [
      { fieldId: 'image-raw-preset-name', label: 'Preset name', value: 'Warm portrait' },
      { fieldId: 'image-ai-prompt', label: 'Generative prompt', value: 'sunset sky' },
      {
        fieldId: 'image-workspace-custom-name',
        label: 'Custom workspace name',
        value: 'Retouching',
      },
      {
        fieldId: 'image-automation-import-text',
        label: 'Action set to import',
        value: '{"name":"Batch"}',
      },
    ];
    for (const field of fields) expect(validateRequiredText([field], 'required-msg')).toEqual([]);
  });

  test('video required fields submit with values', () => {
    const fields = [
      { fieldId: 'video-disc-path', label: 'Disc path', value: '/media/disc.iso' },
      {
        fieldId: 'video-subtitle-external-path',
        label: 'External subtitle path',
        value: '/media/movie.cs.srt',
      },
    ];
    for (const field of fields) expect(validateRequiredText([field], 'required-msg')).toEqual([]);
  });

  test('provider credentials save with any one value', () => {
    expect(subtitleProviderErrors({ apiKey: 'key', username: '', password: '' })).toEqual([]);
    expect(subtitleProviderErrors({ apiKey: '', username: 'user', password: '' })).toEqual([]);
    expect(subtitleProviderErrors({ apiKey: '', username: '', password: 'secret' })).toEqual([]);
  });

  test('provider search runs with a title, or by hash with media open', () => {
    expect(subtitleSearchErrors({ query: 'Dune', hasMedia: false })).toEqual([]);
    expect(subtitleSearchErrors({ query: 'Du', hasMedia: true })).toEqual([]);
    expect(subtitleSearchErrors({ query: '', hasMedia: true })).toEqual([]);
  });
});
