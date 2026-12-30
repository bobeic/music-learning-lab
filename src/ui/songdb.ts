import type { Line } from '../lib/sing-song.ts'

/** A song you added. It lives only in this browser (IndexedDB), never in the repo or online. */
export interface MySong {
  id: string
  title: string
  /** The sound files as you gave them. */
  music: ArrayBuffer | null
  voice: ArrayBuffer
  lines: Line[]
}

function open(): Promise<IDBDatabase> {
  return new Promise((ok, no) => {
    const r = indexedDB.open('music-lab-songs', 1)
    r.onupgradeneeded = () => r.result.createObjectStore('songs', { keyPath: 'id' })
    r.onsuccess = () => ok(r.result)
    r.onerror = () => no(r.error)
  })
}

async function run<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const db = await open()
  try {
    return await new Promise((ok, no) => {
      const tx = db.transaction('songs', mode)
      const r = f(tx.objectStore('songs'))
      tx.oncomplete = () => ok(r.result)
      tx.onerror = tx.onabort = () => no(tx.error)
    })
  } finally {
    db.close()
  }
}

export const allSongs = (): Promise<MySong[]> => run('readonly', (s) => s.getAll() as IDBRequest<MySong[]>)
export const saveSong = (x: MySong): Promise<unknown> => run('readwrite', (s) => s.put(x))
export const removeSong = (id: string): Promise<unknown> => run('readwrite', (s) => s.delete(id))
