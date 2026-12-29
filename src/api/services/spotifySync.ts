import type { IArtistRecord } from "../../interfaces/IArtists";
import type { ISyncProgress, ISyncResult } from "../../interfaces/IRecords";
import { /*type IPlaylistTracksResponse,*/ type IUserPlaylistsResponse, type IFollowedArtistsResponse, type ISavedTracksResponse/*, type IMultiArtistsResponse*/ } from "../../interfaces/ISpotify";
import { getValidAccessToken } from "../auth/pkce";
import { saveArtistIndex } from "../db/libraryDb";


export function normalizeArtistName(name: string): string {
  return name.trim().toLowerCase();
}

export class QuotaExceededError extends Error {
  constructor(message = 'Spotify Development Mode daily quota exceeded for this endpoint.') {
    super(message);
    this.name = 'QuotaExceededError';
  }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

export async function testPlaylist() {
  const playlists: { id: string; name: string }[] = [];
  const me = await spotifyFetch<{ id: string }>('https://api.spotify.com/v1/me');
  let nextPlaylistsUrl: string | null = 'https://api.spotify.com/v1/me/playlists?limit=50';

  while (nextPlaylistsUrl) {
      const data = await spotifyFetch<IUserPlaylistsResponse>(nextPlaylistsUrl);
      for (const pl of data.items) {
        if (pl?.id && pl?.name && pl.owner.id === me.id) {
          playlists.push({ id: pl.id, name: pl.name });
        }
      }
      nextPlaylistsUrl = data.next;
    }

    return playlists
}

async function spotifyFetch<T>(url: string, attempt = 1): Promise<T> { //T specifies JSON shape
  // grab token before each request (refresh if needed)
  const token = await getValidAccessToken();

  if (!token) throw new Error('Not authenticated with Spotify.');

  await sleep(150);

  const response = await fetch(
    url,
    { headers: { Authorization: `Bearer ${token}` }}
  );

  // handle Spotify's rate limit (429 - too many reuqests)
  if (response.status === 429) {
    const errorData = await response.json().catch(() => null);

    // Abort immediately on 24-hour Development Mode quota lockouts
    if (errorData?.error?.reason === 'QUOTA_EXCEEDED') {
      throw new QuotaExceededError();
    }

    // Only auto-retry standard 30-second rolling rate limits
    if (attempt > 3) {
      throw new Error('Spotify rate limit exceeded. Wait 1 minute and try again.');
    }

    await sleep(10 * attempt * 1000);
    return spotifyFetch<T>(url, attempt + 1);
  }
  /*if (response.status === 429) {
    console.log("[retry response]", response)
    if (attempt > 4) {
      throw new Error('Spotify rate limit exceeded. Wait 30-60 seconds and try syncing again.');
    }
    // retry based on Spotify response of retry seconds
    const headerRetry = response.headers.get('Retry-After');
    const waitSeconds = headerRetry ? Number(headerRetry) + 1 : 5 * Math.pow(2, attempt - 1);
    console.warn(`Rate limited (429). Waiting ${waitSeconds}s before retry #${attempt}...`);
    await sleep(waitSeconds * 1000);

    // recursively retry the fetch
    return spotifyFetch<T>(url, attempt + 1);
  }*/

  if (!response.ok) throw new Error(`Spotify API error (${response.status}): ${response.statusText}`);

  return response.json() as Promise<T>;
}

export async function syncSpotifyLibrary(
  onProgress: (status: ISyncProgress) => void
): Promise<ISyncResult> {
  const artistMap = new Map<string, IArtistRecord>();

  // look up artist in map, create new record if the artist doesn't exist
  const getOrCreateArtist = (id: string, name: string, url: string): IArtistRecord => {
    const normalizedName = normalizeArtistName(name);
    let record = artistMap.get(normalizedName);

    if (!record) {
      record = {
        normalizedName,
        id,
        name,
        url,
        likedSongs: [],
        likedSongsCount: 0,
        isFollowing: false,
        playlists: [],
        genres: []
      };

      artistMap.set(normalizedName, record);
    }

    return record;
  }

  // --- fetch followed artists ---
  onProgress({ title: 'Fetching followed artists...' });
  let nextFollowUrl: string | null = 'https://api.spotify.com/v1/me/following?type=artist&limit=50';

  while (nextFollowUrl) { // allows for 'pagination' responses (50 per call)
    const data = await spotifyFetch<IFollowedArtistsResponse>(nextFollowUrl);
    const artists = data.artists;

    (artists.items).forEach(artist => {
      const record = getOrCreateArtist(artist.id, artist.name, artist.external_urls.spotify);
      record.isFollowing = true;
      record.genres = artist.genres || [];
    })

    nextFollowUrl = artists.next;
  }

  onProgress({ title: 'Saving followed artists to IndexedDB...' });
  console.log("[artist map]", Array.from(artistMap.values()));
  await saveArtistIndex(Array.from(artistMap.values()));

  // --- fetch liked songs to scan ---
  let nextLikedUrl: string | null = "https://api.spotify.com/v1/me/tracks?limit=50"
  let likedFetched = 0;

  while (nextLikedUrl) { // allows for 'pagination' responses (50 per call)
    onProgress({ title: `Fetching liked songs (${likedFetched} scanned)...` });
    const data = await spotifyFetch<ISavedTracksResponse>(nextLikedUrl);

    (data.items).forEach(item => {
      if (!item.track?.artists) return;

      // count all individual artists on a song
      (item.track.artists).forEach(artist => {
        if (!artist.id || !artist.name) return;

        const record = getOrCreateArtist(artist.id, artist.name, artist.external_urls.spotify);
        record.likedSongs.push({
          id: item.track.id,
          name: item.track.name,
          url: item.track.external_urls.spotify,
          uri: item.track.uri
        })
        record.likedSongsCount += 1;
      })
    })

    likedFetched += data.items.length;
    nextLikedUrl = data.next;
  }

  //onProgress('Saving liked songs to IndexedDB...');
  //await saveArtistIndex(Array.from(artistMap.values()));

  // --- fetch playlists to scan ---
  /*let playlistQuotaHit = false;

  try {
    onProgress('Fetching your profile...');
    const me = await spotifyFetch<{ id: string }>('https://api.spotify.com/v1/me');

    onProgress('Fetching your created playlists...');
    const playlists: { id: string; name: string }[] = [];
    let nextPlaylistsUrl: string | null = 'https://api.spotify.com/v1/me/playlists?limit=50';

    while (nextPlaylistsUrl) {
      const data = await spotifyFetch<IUserPlaylistsResponse>(nextPlaylistsUrl);
      for (const pl of data.items) {
        if (pl?.id && pl?.name && pl.owner.id === me.id) {
          playlists.push({ id: pl.id, name: pl.name });
        }
      }
      nextPlaylistsUrl = data.next;
    }

    for (let i = 0; i < playlists.length; i++) {
      const playlist = playlists[i];
      onProgress(`Scanning playlist ${i + 1} of ${playlists.length}: "${playlist.name}"...`);

      let nextPlaylistTracksUrl: string | null = `https://api.spotify.com/v1/playlists/${playlist.id}/items?limit=100&fields=next,items(track(name,artists(id,name)))`;

      while (nextPlaylistTracksUrl) {
        const data = await spotifyFetch<IPlaylistTracksResponse>(nextPlaylistTracksUrl);
        for (const item of data.items) {
          if (!item.track?.artists) continue;
          for (const artist of item.track.artists) {
            if (!artist.id || !artist.name) continue;
            const record = getOrCreateArtist(artist.id, artist.name, artist.external_urls.spotify);
            if (!record.playlists.some((existing) => existing.id === playlist.id)) {
              record.playlists.push({ id: playlist.id, name: playlist.name });
            }
          }
        }
        nextPlaylistTracksUrl = data.next;
      }

      // Checkpoint save after every 5 playlists so partial progress is never lost
      if ((i + 1) % 5 === 0) {
        await saveArtistIndex(Array.from(artistMap.values()));
      }
    }
  } catch (err) {
    if (err instanceof QuotaExceededError) {
      playlistQuotaHit = true;
      onProgress('Playlist quota reached — keeping Followed Artists & Liked Songs...');
    } else {
      throw err;
    }
  }*/


  /*onProgress('Fetching your profile..');
  const me = await spotifyFetch<{ id: string }>('https://api.spotify.com/v1/me');
  
  onProgress('Fetching your created playlists...');
  const playlists: { id: string; name: string }[] = [];
  let nextPlaylistsUrl: string | null = 'https://api.spotify.com/v1/me/playlists?limit=50';

  while (nextPlaylistsUrl) { // allows for 'pagination' responses (50 per call)
    const data = await spotifyFetch<IUserPlaylistsResponse>(nextPlaylistsUrl);

    (data.items).forEach(playlist => {
      if (playlist?.id && playlist?.name && playlist.owner.id === me.id) playlists.push({ id: playlist.id, name: playlist.name })
    })

    nextPlaylistsUrl = data.next;
  }

  // scan through playlists
  for (let i = 0; i < playlists.length; i++) {
    const playlist = playlists[i]
    onProgress(`Scanning playlist ${i + 1} of ${playlists.length}: "${playlist.name}"...`);

    let nextPlaylistTracksUrl: string | null = `https://api.spotify.com/v1/playlists/${playlist.id}/items?limit=100&fields=next,items(track(name,artists(id,name)))`;

    while (nextPlaylistTracksUrl) { // allows for 'pagination' responses (100 per call)
      const data = await spotifyFetch<IPlaylistTracksResponse>(nextPlaylistTracksUrl);

      (data.items).forEach(item => {
        if (!item.track?.artists) return;

        (item.track.artists).forEach(artist => {
          if (!artist.id || !artist.name) return;

          const record = getOrCreateArtist(artist.id, artist.name);

          //avoid duplicates
          const alredyListed = record.playlists.some(existing => existing.id === playlist.id);

          if (!alredyListed) {
            record.playlists.push({ id: playlist.id, name: playlist.name });
          }
        })
      });

      nextPlaylistTracksUrl = data.next;
    }
  }*/

  // --- fetch and add genres ---
  /*const artistsMissingGenres = Array.from(artistMap.values()).filter(artist => artist.genres.length === 0 && artist.id);

  for (let i = 0; i < artistsMissingGenres.length; i += 50) {
    const batch = artistsMissingGenres.slice(i, i + 50);

    const progressCount = Math.min(i + 50, artistsMissingGenres.length);
    onProgress(`Fetching genres (${progressCount} of ${artistsMissingGenres.length} artists)...`);

    const idsParam = batch.map(artist => artist.id).join(",");
    const data = await spotifyFetch<IMultiArtistsResponse>(`https://api.spotify.com/v1/artists?ids=${idsParam}`);

    (data.artists).forEach(fullArtist => {
      if (!fullArtist) return;

      const record = artistMap.get(normalizeArtistName(fullArtist.name));

      if (record) {
        record.genres = fullArtist.genres || []
      }
    })
  }*/

  // --- save artist index ---
  onProgress({ title: 'Saving artist index to IndexedDB...' });
  const finalRecords = Array.from(artistMap.values());
  await saveArtistIndex(finalRecords);

  return { records: finalRecords, playlistQuotaHit: false };
}