import { createContext, useContext } from 'react';

export const PhotosContext = createContext(null);

export function usePhotos() {
  const context = useContext(PhotosContext);
  if (!context) {
    throw new Error('usePhotos must be used within a PhotosProvider');
  }
  return context;
}
