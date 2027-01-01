export const LANGUAGE_PACK_REGISTRY_KEY = 'dockflow-language-packs';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export { installLanguagePack } from './install-language-pack';
export { installedPackLanguages } from './installed-pack-languages';
export { invalidateLanguagePackCache } from './language-pack-cache';
export { loadLanguagePacks } from './load-language-packs';
export { removeLanguagePack } from './remove-language-pack';
export { resolvePackMessage } from './resolve-pack-message';
export { saveLanguagePacks } from './save-language-packs';
export { setLanguagePackEnabled } from './set-language-pack-enabled';
