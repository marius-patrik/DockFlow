/**
 * GitHub wiki procedures (Repository parity slice 22,
 * .agents/notes/requirements/github.md §14). GitHub has no wiki API: the wiki is a
 * git repository at https://github.com/<owner>/<repo>.wiki.git.
 * The server keeps a per-account clone under data/github-wiki/,
 * fetches + hard-resets before every read/write (the clone is a
 * cache, never a working copy), and commits + pushes edits with
 * the viewer's identity. The token reaches git through an askpass
 * helper reading the environment — never argv, never the remote
 * URL, never .git/config. Auto-projected as MCP tools.
 */

export { githubWikiProcedures } from './github-wiki/github-wiki-procedures';
