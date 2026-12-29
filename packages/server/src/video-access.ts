import {
  accessSummary,
  classifyAccess,
  mapAccessError,
  searchAccessModules,
} from '@dockflow/client/lib/video-access';
import { z } from 'zod';
import { protectedProcedure } from './procedure';

/**
 * Video slice 33 (parity §36): access-module catalogue, address
 * classification and human error mapping. Auto-MCP; decisions come
 * from the pure engine. Credentials are never echoed back.
 */
export const videoAccessProcedures = {
  accessCatalogue: protectedProcedure
    .input(z.object({ query: z.string().max(120).default('') }).default({ query: '' }))
    .query(({ input }) => ({
      modules: searchAccessModules(input.query),
      summary: accessSummary(),
    })),
  accessClassify: protectedProcedure
    .input(z.object({ address: z.string().max(4096) }))
    .query(({ input }) => classifyAccess(input.address)),
  accessError: protectedProcedure
    .input(z.object({ error: z.string().max(2000) }))
    .query(({ input }) => mapAccessError(input.error)),
};
