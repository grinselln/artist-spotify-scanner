import { useEffect, useMemo, useRef, useState } from 'react';
import {
  exchangeCodeForToken,
  getValidAccessToken,
  logout,
  redirectToSpotifyAuth,
} from './api/auth/pkce';
import type { IArtistRecord } from './interfaces/IArtists';
import type { ILineupMatch, ISyncMetadata, ISyncProgress } from './interfaces/IRecords';
import { getAllCachedArtists, getSyncMetadata } from './api/db/libraryDb';
import { normalizeArtistName, syncSpotifyLibrary/*, testPlaylist*/ } from './api/services/spotifySync';
import { ARTISTS } from './dummy';
import ArtistDisplayRecord from './components/ArtistDisplayRecord/ArtistDisplayRecord';
import { SpotifyProvider } from './providers/SpotifyProvider';
import { fetchSpotifyUserName } from './helpers/spotify';
import SettingsMenu from './components/SettingsMenu/SettingsMenu';

export default function App() {
  const [token, setToken] = useState<string | null>(null);
  const [userName, setUserName] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [artistMap, setArtistMap] = useState<Map<string, IArtistRecord>>(new Map());
  const [syncMeta, setSyncMeta] = useState<ISyncMetadata | null>(null);
  const [syncProgress, setSyncProgress] = useState<ISyncProgress | null>(null);
  const [lineupText, setLineupText] = useState(ARTISTS);
  const [results, setResults] = useState<ILineupMatch[]>([]);
  const [showKnownOnly, setShowKnownOnly] = useState(true);

  // Prevents React StrictMode from exchanging the single-use code twice
  const exchangeAttempted = useRef(false);

  /*const consolePlaylists = async () => {
    const playlists = await testPlaylist();

    console.log("[playlists]", playlists);
  }*/

  const handleSyncLibrary = async () => {
    setError(null);
    setSyncProgress({title: 'Starting library sync...'});

    try {
      const { records, playlistQuotaHit } = await syncSpotifyLibrary((status) => {
        setSyncProgress(status);
      });

      if (playlistQuotaHit) {
        setError('Synced Followed Artists & Liked Songs, but Spotify paused playlist scanning due to its daily quota.');
      }

      const tmpArtistMap = new Map<string, IArtistRecord>();
      records.forEach(record => tmpArtistMap.set(record.normalizedName, record));

      setArtistMap(tmpArtistMap);
      setSyncMeta({
        lastSyncedAt: Date.now(),
        totalArtists: records.length
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Library sync failed');
    } finally {
      setSyncProgress(null);
    }
  }

  const handleScanLineup = () => {
    // split by new line
    const lines = lineupText
      .split(/\r?\n/)
      .map(line => line.trim())
      .filter(line => line.length > 0);

    // handle duplicates
    const seen = new Set<string>();
    const uniqueLines: string[] = [];
    
    lines.forEach(line => {
      const key = normalizeArtistName(line);

      if (!seen.has(key)) {
        seen.add(key);
        uniqueLines.push(line);
      }
    });

    // compare input to cached spotify map
    const matches: ILineupMatch[] = uniqueLines.map(inputName => {
      const normalized = normalizeArtistName(inputName);

      return {
        inputName,
        matchedArtist: artistMap.get(normalized) ?? null
      }
    })

    setResults(matches);
  };

  const handleLogout = () => {
    logout();
    localStorage.removeItem('spotify_user_name');
    setUserName(null);
    setToken(null);
  };

  const { displayedResults, matchedCount } = useMemo(() => {

    const matchedCount = results.filter((r) => r.matchedArtist !== null).length;

    console.log("[results]", results)

    const displayedResults = showKnownOnly
    ? results.filter((r) => r.matchedArtist !== null).sort((a, b) => (b.matchedArtist?.likedSongsCount ?? 0) - (a.matchedArtist?.likedSongsCount ?? 0))
    : results.sort((a, b) => (a.matchedArtist?.name ?? a.inputName).localeCompare(b.matchedArtist?.name ?? b.inputName));

    return {
      matchedCount,
      displayedResults
    }
  }, [results, showKnownOnly]);

  useEffect(() => {
    if (!token) return;

    async function loadCachedLibrary() {
      try {
        const [cachedMap, meta] = await Promise.all([
          getAllCachedArtists(),
          getSyncMetadata(),
        ]);
        setArtistMap(cachedMap);
        setSyncMeta(meta);
      } catch (err) {
        console.error('Failed to read IndexedDB cache:', err);
      }
    }

    loadCachedLibrary();
  }, [token]);

  useEffect(() => {
    async function initAuth() {
      const params = new URLSearchParams(window.location.search);
      const code = params.get('code');
      const authError = params.get('error');

      if (authError) {
        setError(`Spotify login failed: ${authError}`);
        window.history.replaceState({}, '', '/');
        setLoading(false);
        return;
      }

      if (code) {
        // Strip ?code= from the URL immediately so refreshing doesn't reuse it
        window.history.replaceState({}, '', '/');

        if (exchangeAttempted.current) return;
        exchangeAttempted.current = true;

        try {
          const accessToken = await exchangeCodeForToken(code);
          const name = await fetchSpotifyUserName(accessToken);
          setToken(accessToken);
          setUserName(name);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Token exchange failed');
        } finally {
          setLoading(false);
        }
        return;
      }

      // Otherwise check if we already have a valid/refreshable session
      const existingToken = await getValidAccessToken();

      if (existingToken) {
        const name = await fetchSpotifyUserName(existingToken);
        setToken(existingToken);
        setUserName(name);
      } else {
        localStorage.removeItem('spotify_user_name');
        setToken(null);
        setUserName(null);
      }
      setLoading(false);
    }

    initAuth();
  }, []);

  if (loading) return <div style={{ padding: '2rem' }}>Checking Spotify session...</div>;

  return (
    <SpotifyProvider token={token}>
    <div style={{ padding: '2rem', fontFamily: 'system-ui, sans-serif', position: 'relative' }}>
      <SettingsMenu userName={userName} syncMeta={syncMeta} handleSync={handleSyncLibrary} handleLogin={redirectToSpotifyAuth} handleLogout={handleLogout} />
      <h1>Event Lineup Scanner</h1>

      {error && <p style={{ color: 'crimson' }}>{error}</p>}

      {!token ? (
        <button onClick={redirectToSpotifyAuth}>Log in with Spotify</button>
      ) : (
        <div>
          {/*<button onClick={consolePlaylists}>Playlist Test</button>*/}
                    <div
            style={{
              marginTop: '1.5rem',
              padding: '1rem',
              border: '1px solid #ddd',
              borderRadius: '8px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '1rem' }}>
              <button onClick={handleSyncLibrary} disabled={syncProgress !== null}>
                {syncProgress !== null
                  ? 'Syncing...'
                  : syncMeta
                  ? 'Re-sync Library'
                  : 'Sync Spotify Library'}
              </button>

              {syncMeta && (
                <span>
                  Cached <strong>{syncMeta.totalArtists}</strong> artists (Last synced:{' '}
                  {new Date(syncMeta.lastSyncedAt).toLocaleString()})
                </span>
              )}
            </div>

            {syncProgress && (
              <p style={{ marginTop: '0.75rem', color: '#555' }}>{syncProgress.title}</p>
            )}
          </div>
                      {/* --- LINEUP INPUT SECTION --- */}
          <div style={{ marginTop: '2rem' }}>
            <h2>Paste Event Lineup</h2>
            <p style={{ color: '#555', marginBottom: '0.5rem' }}>
              Enter one artist per line:
            </p>

            <textarea
              rows={8}
              value={lineupText}
              onChange={(e) => setLineupText(e.target.value)}
              placeholder={'Radiohead\nFred again..\nTame Impala\nKhruangbin'}
              style={{
                width: '100%',
                maxWidth: '600px',
                padding: '0.75rem',
                fontFamily: 'inherit',
                fontSize: '1rem',
                borderRadius: '6px',
                border: '1px solid #ccc',
                display: 'block',
              }}
            />

            <div style={{ marginTop: '0.75rem', display: 'flex', gap: '1rem', alignItems: 'center' }}>
              <button
                onClick={handleScanLineup}
                disabled={artistMap.size === 0 || lineupText.trim().length === 0}
              >
                Scan Lineup
              </button>

              {artistMap.size === 0 && (
                <span style={{ color: '#b45309', fontSize: '0.9rem' }}>
                  Sync your Spotify library first before scanning a lineup.
                </span>
              )}
            </div>
          </div>
          {/* --- RESULTS TABLE SECTION --- */}
          {results.length > 0 && (
            <div style={{ marginTop: '2rem' }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: '1rem',
                }}
              >
                <h3>
                  Matches: {matchedCount} of {results.length} artists known
                </h3>

                <label style={{ cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                  <input
                    type="checkbox"
                    checked={showKnownOnly}
                    onChange={(e) => setShowKnownOnly(e.target.checked)}
                  />
                  Show known artists only
                </label>
              </div>

                <div className="artist-display">
              {displayedResults.map(({ inputName, matchedArtist }) => (
                  <ArtistDisplayRecord key={inputName} inputName={inputName} matchedArtist={matchedArtist} token={token} />
                ))}
          </div>
              {/*<table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  textAlign: 'left',
                }}
              >
                <thead>
                  <tr style={{ borderBottom: '2px solid #ddd' }}>
                    <th style={{ padding: '0.75rem' }}>Lineup Artist</th>
                    <th style={{ padding: '0.75rem' }}>Following</th>
                    <th style={{ padding: '0.75rem' }}>Liked Songs</th>
                    <th style={{ padding: '0.75rem' }}>Playlists</th>
                    <th style={{ padding: '0.75rem' }}>Genres</th>
                  </tr>
                </thead>
                <tbody>
                  {displayedResults.map(({ inputName, matchedArtist }) => (
                    <tr
                      key={inputName}
                      style={{
                        borderBottom: '1px solid #eee',
                        backgroundColor: matchedArtist ? '#f0fdf4' : 'transparent',
                      }}
                    >
                      <td style={{ padding: '0.75rem', fontWeight: matchedArtist ? 600 : 400 }}>
                        {matchedArtist ? matchedArtist.name : inputName}
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        {matchedArtist?.isFollowing ? 'Yes' : '—'}
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        {matchedArtist && matchedArtist.likedSongsCount > 0
                          ? matchedArtist.likedSongsCount
                          : '—'}
                      </td>
                      <td style={{ padding: '0.75rem' }}>
                        {matchedArtist && matchedArtist.playlists.length > 0
                          ? matchedArtist.playlists.map((p) => p.name).join(', ')
                          : '—'}
                      </td>
                      <td style={{ padding: '0.75rem', color: '#555' }}>
                        {matchedArtist && matchedArtist.genres.length > 0
                          ? matchedArtist.genres.join(', ')
                          : '—'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>*/}
            </div>
          )}

        </div>
      )}
    </div>
    </SpotifyProvider>
  );
}
