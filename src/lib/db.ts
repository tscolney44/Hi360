export type StoreName = 'kv' | 'lyrics' | 'downloads';
const STORES: StoreName[] = ['kv', 'lyrics', 'downloads'];

let dbPromise: Promise<IDBDatabase | null> | null = null;
const mem: Record<StoreName, Map<string, unknown>> = {
  kv: new Map(),
  lyrics: new Map(),
  downloads: new Map(),
};

function open(): Promise<IDBDatabase | null> {
  if (!dbPromise) {
    dbPromise = new Promise((resolve) => {
      try {
        if (typeof indexedDB === 'undefined') return resolve(null);
        const req = indexedDB.open('hi360', 1);
        req.onupgradeneeded = () => {
          const db = req.result;
          for (const n of STORES) if (!db.objectStoreNames.contains(n)) db.createObjectStore(n);
        };
        req.onsuccess = () => resolve(req.result);
        req.onerror = () => resolve(null);
        req.onblocked = () => resolve(null);
      } catch {
        resolve(null);
      }
    });
  }
  return dbPromise;
}

export async function dbGet<T>(store: StoreName, key: string): Promise<T | undefined> {
  const db = await open();
  if (!db) return mem[store].get(key) as T | undefined;
  return new Promise((resolve) => {
    try {
      const r = db.transaction(store).objectStore(store).get(key);
      r.onsuccess = () => resolve(r.result as T | undefined);
      r.onerror = () => resolve(undefined);
    } catch {
      resolve(undefined);
    }
  });
}

/** Resolves false if the write failed (for example storage quota exceeded). */
export async function dbPut(store: StoreName, key: string, value: unknown): Promise<boolean> {
  const db = await open();
  if (!db) {
    mem[store].set(key, value);
    return true;
  }
  return new Promise((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).put(value, key);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => resolve(false);
      tx.onabort = () => resolve(false);
    } catch {
      resolve(false);
    }
  });
}

export async function dbDelete(store: StoreName, key: string): Promise<void> {
  const db = await open();
  if (!db) {
    mem[store].delete(key);
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).delete(key);
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}

export async function dbClear(store: StoreName): Promise<void> {
  const db = await open();
  if (!db) {
    mem[store].clear();
    return;
  }
  await new Promise<void>((resolve) => {
    try {
      const tx = db.transaction(store, 'readwrite');
      tx.objectStore(store).clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => resolve();
      tx.onabort = () => resolve();
    } catch {
      resolve();
    }
  });
}
