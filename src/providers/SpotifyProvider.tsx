/// <reference types="spotify-web-playback-sdk" />
import { useEffect, useRef, useState, type ReactNode } from 'react';
import { SpotifyContext } from './SpotifyContext';

interface SpotifyProviderProps {
  token: string;
  children: ReactNode;
}

export function SpotifyProvider({ token, children }: SpotifyProviderProps) {
  const playerRef = useRef<Spotify.Player | null>(null);
  const [deviceId, setDeviceId] = useState<string | null>(null);
  const [isPaused, setIsPaused] = useState(true);
  const [currentTrackUri, setCurrentTrackUri] = useState<string | null>(null);

  useEffect(() => {
    if (!token || playerRef.current) return;

    const initializePlayer = () => {
      if (playerRef.current) return;

      const player = new window.Spotify.Player({
        name: 'React Web Player',
        getOAuthToken: (cb) => cb(token),
        volume: 0.5,
      });

      player.addListener('ready', ({ device_id }) => {
        console.log('Spotify Player Ready:', device_id);
        setDeviceId(device_id);
      });

      player.addListener('player_state_changed', (state) => {
        console.log("[state]", state);
        if (!state) return;

        const track = state.track_window.current_track;
        // Use the original requested URI if Spotify relinked the track, otherwise use the active URI
        const activeUri = track?.linked_from?.uri ?? track?.uri ?? null;

        setIsPaused(state.paused); // Updates to true when paused, false when playing
        setCurrentTrackUri(activeUri);
      });

      player.addListener('initialization_error', ({ message }) => console.error(message));
      player.addListener('authentication_error', ({ message }) => console.error(message));
      player.addListener('account_error', ({ message }) => console.error(message));

      player.connect();
      playerRef.current = player;
    };

    if (!document.getElementById('spotify-player-script')) {
      const script = document.createElement('script');
      script.id = 'spotify-player-script';
      script.src = 'https://sdk.scdn.co/spotify-player.js';
      script.async = true;
      document.body.appendChild(script);
    }

    if (window.Spotify) {
      initializePlayer();
    } else {
      window.onSpotifyWebPlaybackSDKReady = initializePlayer;
    }
  }, [token]);

  const playTrack = async (spotifyUri: string) => {
    if (!deviceId) return;

    await fetch(`https://api.spotify.com/v1/me/player/play?device_id=${deviceId}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify({ uris: [spotifyUri] }),
    });
  };

  const togglePlay = async () => {
    await playerRef.current?.activateElement();
    await playerRef.current?.togglePlay();
  };

  return (
    <SpotifyContext.Provider value={{ deviceId, playTrack, togglePlay, isPaused, currentTrackUri }}>
      {children}
    </SpotifyContext.Provider>
  );
}
