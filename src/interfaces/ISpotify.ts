export interface ISpotifyArtistBase {
  id: string;
  name: string;
  external_urls: {
    spotify: string;
  }
}

export interface ISpotifyArtistFull extends ISpotifyArtistBase {
  genres: string[];
}

export interface IFollowedArtistsResponse {
  artists: {
    items: ISpotifyArtistFull[];
    next: string | null;
  };
}

export interface ISavedTracksResponse {
  items: {
    track: {
      id: string;
      name: string;
      external_urls: {
        spotify: string;
      }
      uri: string;
      artists: ISpotifyArtistBase[];
    } | null;
  }[];
  next: string | null;
}

/*export interface IUserPlaylistsResponse {
  items: ({
    id: string;
    name: string;
  } | null)[];
  next: string | null;
}*/

export interface IUserPlaylistsResponse {
  items: ({
    id: string;
    name: string;
    owner: { id: string };
  } | null)[];
  next: string | null;
}


export interface IPlaylistTracksResponse {
  items: {
    track: {
      artists: ISpotifyArtistBase[];
    } | null;
  }[];
  next: string | null;
}

export interface IMultiArtistsResponse {
  artists: (ISpotifyArtistFull | null)[];
}
