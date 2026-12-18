// IndexedDB storage: books (with the EPUB file and last position) and highlights.
let dbName = 'oldbook-db'
let dbPromise = null

export const useDatabase = name => { dbName = name; dbPromise = null }
export const closeDatabase = () => dbPromise?.then(db => db.close())

const req = r => new Promise((resolve, reject) => {
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})

const open = () => dbPromise ??= new Promise((resolve, reject) => {
  const r = indexedDB.open(dbName, 2)
  r.onupgradeneeded = e => {
    const db = r.result
    if (e.oldVersion < 1) {
      db.createObjectStore('books', { keyPath: 'id' })
      db.createObjectStore('highlights', { keyPath: 'id' }).createIndex('bookId', 'bookId')
    }
    if (e.oldVersion < 2) {
      // v2: reading positions live apart from the book record, so a page turn
      // doesn't rewrite the stored EPUB file. Carry over v1 positions.
      const progress = db.createObjectStore('progress', { keyPath: 'id' })
      if (e.oldVersion >= 1) {
        r.transaction.objectStore('books').openCursor().onsuccess = ev => {
          const cursor = ev.target.result
          if (!cursor) return
          if (cursor.value.cfi) progress.put({ id: cursor.value.id, cfi: cursor.value.cfi })
          cursor.continue()
        }
      }
    }
  }
  r.onsuccess = () => resolve(r.result)
  r.onerror = () => reject(r.error)
})

// Runs fn(stores…) in one transaction and resolves when it commits.
const tx = async (names, mode, fn) => {
  const t = (await open()).transaction(names, mode)
  const result = fn(...names.map(n => t.objectStore(n)))
  await new Promise((resolve, reject) => {
    t.oncomplete = resolve
    t.onerror = t.onabort = () => reject(t.error)
  })
  return result instanceof IDBRequest ? result.result : result
}

export const addBook = async (file, { title, author, cover }) => {
  const id = crypto.randomUUID()
  await tx(['books'], 'readwrite', s =>
    s.add({ id, title, author, cover, file, addedAt: Date.now() }))
  return id
}

export const listBooks = async () => {
  const all = await tx(['books'], 'readonly', s => s.getAll())
  return all
    .map(({ id, title, author, cover, addedAt }) => ({ id, title, author, cover, addedAt }))
    .sort((a, b) => b.addedAt - a.addedAt)
}

export const getBook = async id => {
  const [book, progress] = await tx(['books', 'progress'], 'readonly', (books, progress) =>
    Promise.all([req(books.get(id)), req(progress.get(id))]))
  return book && { ...book, cfi: progress?.cfi ?? book.cfi ?? null }
}

export const removeBook = async id => {
  await tx(['books', 'highlights', 'progress'], 'readwrite', (books, highlights, progress) => {
    books.delete(id)
    progress.delete(id)
    req(highlights.index('bookId').getAllKeys(id))
      .then(keys => keys.forEach(k => highlights.delete(k)))
  })
}

export const saveProgress = (id, cfi) =>
  tx(['progress'], 'readwrite', s => { s.put({ id, cfi }) })

export const addHighlight = async (bookId, cfi, text) => {
  const h = { id: crypto.randomUUID(), bookId, cfi, text, createdAt: Date.now() }
  await tx(['highlights'], 'readwrite', s => s.add(h))
  return h
}

export const listHighlights = bookId =>
  tx(['highlights'], 'readonly', s => s.index('bookId').getAll(bookId))

export const removeHighlight = id => tx(['highlights'], 'readwrite', s => s.delete(id))
