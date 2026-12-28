/**
 * Profiles & themes: profile picker, theme stack editor (ordered layers,
 * later overrides earlier), icon browser/mappings/custom uploads, and
 * folder/zip import-export. A profile is a folder of JSONs; built-ins
 * ship in repo .data/resourcepacks/, user profiles persist in the settings record
 * (localStorage + Postgres) and mirror to .data/user-profiles/<userId>/.
 */
/**
 * Sync input for one profile folder: only present layers are sent
 * (absent ones stay absent at runtime, so the server removes their
 * files); the input type lists every layer kind.
 */

/** Split into declaration parts under ./ProfileStackEditor/ so no single file is a god-file. */
export { ProfileStackEditor } from './ProfileStackEditor/part-02';
