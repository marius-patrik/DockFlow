import { ignoreCaughtError } from '@dockflow/lib/caught-error/ignore-caught-error';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { Cast, Pause, Play, Radio, Square, Tv, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';
import { NumericInput } from '@/components/NumericInput';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { toast } from '@/components/ui/toast';
import { readScopedMirror } from '@/lib/account-mirror/read-scoped-mirror';
import { writeScopedMirror } from '@/lib/account-mirror/write-scoped-mirror';
import { fetchAllKeysetPages } from '@/lib/fetch-all-keyset-pages';
import { useTRPC, useTRPCClient } from '@/lib/trpc';
import { CAST_STATUS, RENDERER_PROFILES } from '@/lib/video-cast';

/**
 * Video slice 20 (parity §24): SSDP discovery, DLNA renderer picker +
 * transport, tokenised DLNA media-server share, Chromecast/AirPlay
 * browser pickers with honest status. Discovered renderers persist to
 * localStorage so the global toolbar Cast submenu can offer them; the
 * toolbar dispatches `dockflow-video-cast` and this section casts the
 * current file with the auto (fallback-transcode) profile.
 */

export interface CachedRenderer {
  descriptionUrl: string;
  friendlyName: string | null;
  canRender: boolean;
  canBrowse: boolean;
}

export const RENDERERS_KEY = 'dockflow.video.renderers';

export type ProfileId = 'auto' | 'original' | '1080p' | '720p' | '480p' | 'audio';
