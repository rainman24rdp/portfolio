import { useState, useCallback, useRef } from 'react';
import { supabase } from '../lib/supabase';

import { PhotosContext } from './usePhotos';

const CACHE_TTL = 5 * 60 * 1000; // 5 minutes

export function PhotosProvider({ children }) {
  const [photos, setPhotos] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const requestId = useRef(0);
  const lastFetchedAt = useRef(0);

  const fetchPhotos = useCallback(async (force = false) => {
    const now = Date.now();
    if (!force && lastFetchedAt.current && now - lastFetchedAt.current < CACHE_TTL) {
      return; // Use cached data
    }

    const id = ++requestId.current;
    setLoading(true);
    try {
      const { data, error } = await supabase
        .from('photos')
        .select('*')
        .order('created_at', { ascending: false });

      if (id !== requestId.current) return;
      if (error) throw error;
      setPhotos(data || []);
      setError(null);
      lastFetchedAt.current = Date.now();
    } catch (err) {
      if (id === requestId.current) setError(err.message);
    } finally {
      if (id === requestId.current) setLoading(false);
    }
  }, []);

  // Force refresh (e.g. after admin uploads)
  const refresh = useCallback(() => fetchPhotos(true), [fetchPhotos]);

  return (
    <PhotosContext.Provider value={{ photos, loading, error, fetchPhotos, refresh }}>
      {children}
    </PhotosContext.Provider>
  );
}
