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
  const r = indexedDB.open(dbName, 1)
  r.onupgradeneeded = () => {
    const db = r.result
    db.createObjectStore('books', { keyPath: 'id' })
    db.createObjectStore('highlights', { keyPath: 'id' }).createIndex('bookId', 'bookId')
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
    s.add({ id, title, author, cover, file, addedAt: Date.now(), cfi: null }))
  return id
}

export const listBooks = async () => {
  const all = await tx(['books'], 'readonly', s => s.getAll())
  return all
    .map(({ id, title, author, cover, addedAt }) => ({ id, title, author, cover, addedAt }))
    .sort((a, b) => b.addedAt - a.addedAt)
}

export const getBook = id => tx(['books'], 'readonly', s => s.get(id))

export const removeBook = async id => {
  await tx(['books', 'highlights'], 'readwrite', (books, highlights) => {
    books.delete(id)
    req(highlights.index('bookId').getAllKeys(id))
      .then(keys => keys.forEach(k => highlights.delete(k)))
  })
}

export const saveProgress = (id, cfi) =>
  tx(['books'], 'readwrite', s => {
    req(s.get(id)).then(book => { if (book) s.put({ ...book, cfi }) })
  })

export const addHighlight = async (bookId, cfi, text) => {
  const h = { id: crypto.randomUUID(), bookId, cfi, text, createdAt: Date.now() }
  await tx(['highlights'], 'readwrite', s => s.add(h))
  return h
}

export const listHighlights = bookId =>
  tx(['highlights'], 'readonly', s => s.index('bookId').getAll(bookId))

export const removeHighlight = id => tx(['highlights'], 'readwrite', s => s.delete(id))
