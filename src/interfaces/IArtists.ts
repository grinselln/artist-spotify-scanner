export interface IArtistRecord {
  normalizedName: string; // Lowercase name used as the primary lookup key
  id: string;             // Spotify's unique Artist ID
  name: string;           // Original display name
  url: string;            // Spotify link to artist
  likedSongs: { id: string, name: string, url: string, uri: string}[]
  likedSongsCount: number;
  isFollowing: boolean;
  playlists: { id: string; name: string }[];
  genres: string[];
}