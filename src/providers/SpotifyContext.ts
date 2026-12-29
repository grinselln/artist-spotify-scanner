import { createContext, useContext } from 'react';

export interface SpotifyContextType {
  deviceId: string | null;
  playTrack: (spotifyUri: string) => Promise<void>;
  togglePlay: () => void;
  isPaused: boolean;
  currentTrackUri: string | null;
}

export const SpotifyContext = createContext<SpotifyContextType | null>(null);

export const useSpotify = () => {
  const context = useContext(SpotifyContext);
  if (!context) {
    throw new Error('useSpotify must be used inside a SpotifyProvider');
  }
  return context;
}