export interface BlobCache {
  getMany(shas: string[]): Promise<Map<string, string>>
  setMany(entries: Iterable<[string, string]>): Promise<void>
  prune(activeShas: Set<string>): Promise<void>
  clear(): Promise<void>
}

const dbName = 'alex-tasks:blob-cache:v1'
const storeName = 'blobs'
const repoIndex = 'by_repository'

type StoredBlob = { key: string; repository: string; sha: string; text: string }

function openDatabase(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    try {
      const request = indexedDB.open(dbName, 1)
      request.onupgradeneeded = () => {
        const db = request.result
        if (!db.objectStoreNames.contains(storeName)) {
          const store = db.createObjectStore(storeName, { keyPath: 'key' })
          store.createIndex(repoIndex, 'repository', { unique: false })
        }
      }
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

function keyFor(repository: string, sha: string) {
  return `${repository}:${sha}`
}

export function createIndexedDbBlobCache(repository: string): BlobCache {
  let dbPromise: Promise<IDBDatabase | null> | null = null
  const db = () => (dbPromise ??= openDatabase())

  return {
    async getMany(shas) {
      const result = new Map<string, string>()
      if (!shas.length) return result
      const database = await db()
      if (!database) return result
      return new Promise(resolve => {
        try {
          const tx = database.transaction(storeName, 'readonly')
          const store = tx.objectStore(storeName)
          for (const sha of shas) {
            const req = store.get(keyFor(repository, sha))
            req.onsuccess = () => {
              const row = req.result as StoredBlob | undefined
              if (row && typeof row.text === 'string') result.set(sha, row.text)
            }
          }
          tx.oncomplete = () => resolve(result)
          tx.onerror = () => resolve(result)
          tx.onabort = () => resolve(result)
        } catch {
          resolve(result)
        }
      })
    },

    async setMany(entries) {
      const list = Array.from(entries)
      if (!list.length) return
      const database = await db()
      if (!database) return
      return new Promise(resolve => {
        try {
          const tx = database.transaction(storeName, 'readwrite')
          const store = tx.objectStore(storeName)
          for (const [sha, text] of list) {
            store.put({ key: keyFor(repository, sha), repository, sha, text } satisfies StoredBlob)
          }
          tx.oncomplete = () => resolve()
          tx.onerror = () => resolve()
          tx.onabort = () => resolve()
        } catch {
          resolve()
        }
      })
    },

    async prune(activeShas) {
      const database = await db()
      if (!database) return
      return new Promise(resolve => {
        try {
          const tx = database.transaction(storeName, 'readwrite')
          const index = tx.objectStore(storeName).index(repoIndex)
          const cursorReq = index.openCursor(IDBKeyRange.only(repository))
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result
            if (!cursor) return
            const row = cursor.value as StoredBlob
            if (!activeShas.has(row.sha)) cursor.delete()
            cursor.continue()
          }
          tx.oncomplete = () => resolve()
          tx.onerror = () => resolve()
          tx.onabort = () => resolve()
        } catch {
          resolve()
        }
      })
    },

    async clear() {
      const database = await db()
      if (!database) return
      return new Promise(resolve => {
        try {
          const tx = database.transaction(storeName, 'readwrite')
          const index = tx.objectStore(storeName).index(repoIndex)
          const cursorReq = index.openCursor(IDBKeyRange.only(repository))
          cursorReq.onsuccess = () => {
            const cursor = cursorReq.result
            if (!cursor) return
            cursor.delete()
            cursor.continue()
          }
          tx.oncomplete = () => resolve()
          tx.onerror = () => resolve()
          tx.onabort = () => resolve()
        } catch {
          resolve()
        }
      })
    },
  }
}

export async function clearAllBlobCaches(): Promise<void> {
  const database = await openDatabase()
  if (!database) return
  return new Promise(resolve => {
    try {
      const tx = database.transaction(storeName, 'readwrite')
      tx.objectStore(storeName).clear()
      tx.oncomplete = () => { database.close(); resolve() }
      tx.onerror = () => { database.close(); resolve() }
      tx.onabort = () => { database.close(); resolve() }
    } catch {
      database.close()
      resolve()
    }
  })
}
