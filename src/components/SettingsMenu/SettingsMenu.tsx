import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import styles from "./SettingsMenu.module.scss"
import { faGear } from "@fortawesome/free-solid-svg-icons";
import { useState } from "react";
import type { ISyncMetadata } from "../../interfaces/IRecords";

interface ISettingsMenu {
  userName: string;
  syncMeta: ISyncMetadata;
  handleSync: () => Promise<void>;
  handleLogin: () => Promise<void>;
  handleLogout: () => void;
}

const SettingsMenu = (props: ISettingsMenu) => {
  const { userName, syncMeta, handleSync, handleLogin, handleLogout } = props;

  const [showMenu, setShowMenu] = useState<boolean>(false);

  const onSync = () => {
    setShowMenu(false);
    handleSync();
  }

  const onLogin = () => {
    setShowMenu(false);
    handleLogin();
  }

  const onLogout = () => {
    setShowMenu(false);
    handleLogout();
  }

  return (
    <div className={styles['settings-wrapper']}>
      <div className={styles['settings-header']}>
        <span className={`${styles.user}${userName ? ` ${styles.connected}` : ""}`}>{userName ? `Connected as ${userName}` : "Not connected to Spotify" }</span>
        <button onClick={() => setShowMenu(!showMenu)}>
          <FontAwesomeIcon icon={faGear} />
        </button>
      </div>
      {showMenu && (
        <ul className={styles['settings-menu']}>
          <li>
            <p>Total artists cached: {syncMeta?.totalArtists ?? 0}</p>
            <p>Last synced: {syncMeta?.lastSyncedAt ? new Date(syncMeta.lastSyncedAt).toLocaleString() : 'n/a'}</p>
          </li>
          <li><button onClick={onSync} disabled={!userName}>Re-sync Library</button></li>
          {userName ? (
            <li><button onClick={onLogout}>Logout</button></li>
          ) : (
            <li><button onClick={onLogin}>Login</button></li>
          )}
          
        </ul>
      )}
    </div>
  )
};

export default SettingsMenu;