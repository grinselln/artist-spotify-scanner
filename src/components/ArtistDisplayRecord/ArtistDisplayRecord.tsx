import { useState } from "react";
import type { IArtistRecord } from "../../interfaces/IArtists";
import { useSpotify } from "../../providers/SpotifyContext";
import styles from "./ArtistDisplayRecord.module.scss"

interface IArtistDisplayRecord {
  inputName: string;
  matchedArtist: IArtistRecord;
  token: string;
}

const ArtistDisplayRecord = (props: IArtistDisplayRecord) => {
  const { inputName, matchedArtist } = props;

  const { deviceId, isPaused, currentTrackUri,playTrack,togglePlay } = useSpotify();

  const [showSongs, setShowSongs] = useState<boolean>(false);

  const handleClick = async (isCurrent, uri, name) => {
    console.log("[clicked]", name, uri);
    if (isCurrent) {
      console.log("[is current]");
      await togglePlay();
    } else {
      console.log("[play]");
      await playTrack(uri);
    }
  };

  return (
    <div className={`${styles['artist-record']}${matchedArtist !== null ? ` ${styles.active}` : ""}`}>
      <div className={styles['record-header']}>
        <div className={styles.title}>
          <h3>{matchedArtist ? matchedArtist.name : inputName}</h3>
          {matchedArtist?.isFollowing && (<span className={styles.badge}>Following</span>)}
        </div>
        {matchedArtist?.likedSongsCount > 0 && (
          <button className={styles.badge} onClick={() => setShowSongs(!showSongs)}>{showSongs ? "Hide" : "View"} {matchedArtist.likedSongsCount} liked song{matchedArtist.likedSongsCount > 1 ? "s" : ""}</button>
        )}
      </div>
      {showSongs && matchedArtist?.likedSongsCount > 0 && (
        <div className={styles['record-body']}>
          {matchedArtist.likedSongs.map(song => {
            const isCurrentTrack = currentTrackUri === song.uri;
            const isPlayingThisTrack = isCurrentTrack && !isPaused;
            //console.log("[song / is playing / is current]", song.name, song.uri, currentTrackUri, isPlayingThisTrack, isCurrentTrack)

            return (
            <div key={song.uri} className={`${styles.song}${isPlayingThisTrack ? ` ${styles.active}` : ""}`}>
              <h4>{song.name}</h4>
              <button type="button" disabled={!deviceId} onClick={() => handleClick(isCurrentTrack, song.uri, song.name)}>
                {isPlayingThisTrack ? 'Pause' : 'Play'}
              </button>
            </div>
          )})}
        </div>
      )}
      
      
      {/*matchedArtist?.likedSongsCount > 0 && (
        <>
        
        <span>{matchedArtist.likedSongs[0].name}</span>
         
        </>
        )*/}
      
    </div>
  )
}

export default ArtistDisplayRecord;