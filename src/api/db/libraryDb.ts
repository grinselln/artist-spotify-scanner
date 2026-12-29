import type { IArtistRecord } from "../../interfaces/IArtists";
import type { ISyncMetadata } from "../../interfaces/IRecords";

const DB_NAME = 'lineup-scanner';
const DB_VERSION = 1;
const ARTISTS_STORE = 'artists';
const META_STORE = 'meta';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    console.log("[1. in promise]");
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    console.log("[2. open]");
    // Runs ONLY when the database is created for the first time or DB_VERSION increases
    request.onupgradeneeded = () => {
      console.log("[3. new]");
      const db = request.result;

      if (!db.objectStoreNames.contains(ARTISTS_STORE)) {
        console.log("[4. artists]");
        db.createObjectStore(ARTISTS_STORE, { keyPath: 'normalizedName' });
      }

      if (!db.objectStoreNames.contains(META_STORE)) {
        console.log("[5. meta]");
        db.createObjectStore(META_STORE)
      }
    }
    request.onblocked = () => {
      console.warn('IndexedDB open blocked — close other tabs or DevTools IndexedDB viewer.');
      reject(new Error('Database blocked by another open tab or DevTools.'));
    };

    request.onsuccess = () => {
      console.log("[6. success]");
      const db = request.result;
      // Release lock immediately if another tab or hot-reload requests a version change
      db.onversionchange = () => db.close();
      resolve(db);
    }
    request.onerror = () => reject(request.error);
  })
}

export async function saveArtistIndex(artists: IArtistRecord[]): Promise<void> {
  console.log('1. Calling openDB() with', artists.length, 'artists...');
  const db = await openDB();
  console.log('2. openDB() succeeded! Object stores:', Array.from(db.objectStoreNames));

  return new Promise((resolve, reject) => {
    const t = db.transaction([ARTISTS_STORE, META_STORE], 'readwrite');
    console.log('3. Transaction created');
    const artistStore = t.objectStore(ARTISTS_STORE);
    const metaStore = t.objectStore(META_STORE);

    // remove stale data before fresh sync
    artistStore.clear();
    artists.forEach(artist => artistStore.put(artist));

    // save metadata to manual key
    const meta: ISyncMetadata = {
      lastSyncedAt: Date.now(),
      totalArtists: artists.length
    }
    metaStore.put(meta, 'syncInfo');
    console.log('4. Queued all puts, waiting for tx.oncomplete...');

    t.oncomplete = () => {
      console.log('5. tx.oncomplete fired!');
      db.close();
      resolve();
    };
    t.onerror = () => {
      console.error('tx.onerror:', t.error);
      reject(t.error);
    };
    t.onabort = () => reject(t.error || new Error('IndexedDB transaction aborted'));
  })
}

export async function getAllCachedArtists(): Promise<Map<string, IArtistRecord>> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const t = db.transaction(ARTISTS_STORE, 'readonly');
    const artistStore = t.objectStore(ARTISTS_STORE);
    const request = artistStore.getAll();

    request.onsuccess = () => {
      const artistMap = new Map<string, IArtistRecord>();

      request.result.forEach(artist => artistMap.set(artist.normalizedName, artist));

      resolve(artistMap);
    }

    request.onerror = () => reject(request.error)
  })
}

export async function getSyncMetadata(): Promise<ISyncMetadata | null> {
  const db = await openDB();

  return new Promise((resolve, reject) => {
    const t = db.transaction(META_STORE, 'readonly');
    const metaStore = t.objectStore(META_STORE);
    const request = metaStore.get('syncInfo');

    request.onsuccess = () => resolve((request.result) || null);
    request.onerror = () => reject(request.error);
  })
}