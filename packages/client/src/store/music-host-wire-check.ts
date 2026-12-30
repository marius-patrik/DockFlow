import type {
  MusicInputs,
  MusicOutputs,
} from '@dockflow/plugin-music/components/music-host/music-host-types';
import { type RouterInputs, type RouterOutputs } from '@/lib/trpc';

/**
 * Wire-shape drift check for the music plugin host (issue #319), kept in
 * its own module so it resolves outside the register-music-host <->
 * layout/panel-registry import cycle.
 *
 * Assignability asserts: declared inputs must be accepted by the
 * server, and declared outputs must still match the server's answer
 * shapes (field removal/retyping breaks this; the snapshot's
 * optionality is panel-facing, so the check runs declared -> real).
 * Server drift breaks this file's
 * typecheck instead of silently desyncing the panel. (Assignment
 * asserts, not conditional types: the 185-procedure conditional does
 * not reduce reliably in this program.)
 */
const inputsMatchRouter: { [K in keyof MusicInputs]: RouterInputs['music'][K] } =
  null as unknown as MusicInputs;
const outputsMatchRouter: Pick<RouterOutputs['music'], keyof MusicOutputs> =
  null as unknown as MusicOutputs;
void inputsMatchRouter;
void outputsMatchRouter;
