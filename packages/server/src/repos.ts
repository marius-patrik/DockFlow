/**
 * Repo selector procedures (.agents/notes/requirements/repo-selector.md): local
 * workspace folders + clones, ALL of the user's GitHub repos (full
 * pagination), public GitHub search, clone-and-activate.
 *
 * Implementation lives one function per file in `./repos/`; this
 * barrel keeps the public API for existing importers.
 */
export { reposRouter } from './repos/repos-router';
