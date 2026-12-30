import { useEffect, useState } from 'react';
import { loadVectorPreferences, VECTOR_PREFERENCES_EVENT } from '@/lib/illustrator/preferences';
import type { VectorPreferences } from '@/lib/illustrator/workspace';

/** Live vector preferences for panels outside the canvas ctx. */
export function useVectorPreferences(): VectorPreferences {
  const [prefs, setPrefs] = useState<VectorPreferences>(() => loadVectorPreferences());
  useEffect(() => {
    const reload = () => setPrefs(loadVectorPreferences());
    window.addEventListener(VECTOR_PREFERENCES_EVENT, reload);
    return () => window.removeEventListener(VECTOR_PREFERENCES_EVENT, reload);
  }, []);
  return prefs;
}
