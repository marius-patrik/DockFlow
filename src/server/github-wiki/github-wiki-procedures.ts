import { wikiReadProcedures } from './wiki-read-procedures';
import { wikiWriteProcedures } from './wiki-write-procedures';

export const githubWikiProcedures = {
  ...wikiReadProcedures,
  ...wikiWriteProcedures,
};
