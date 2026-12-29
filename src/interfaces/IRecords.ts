import type { IArtistRecord } from "./IArtists";

export interface ISyncMetadata {
  lastSyncedAt: number;   // Unix timestamp of last full library sync
  totalArtists: number;
}

export interface ISyncResult {
  records: IArtistRecord[];
  playlistQuotaHit: boolean;
}

export interface ILineupMatch {
  inputName: string;              // Exactly what you pasted (e.g., "FRED AGAIN..")
  matchedArtist: IArtistRecord | null; // Your cached Spotify data, or null if unknown
}

export interface ISyncProgress {
  title: string;
  currentRecords?: number;
  totalRecords?: number;
}