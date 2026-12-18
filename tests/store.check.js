// In-browser self-check for js/store.js. Open tests/store.html; it prints PASS or FAIL.
import * as store from '../js/store.js'

const DB = 'oldbook-test-' + Date.now()
const out = document.getElementById('out')
const assert = (ok, msg) => { if (!ok) throw new Error(msg) }
const file = name => new File(['x'], name, { type: 'application/epub+zip' })

try {
  store.useDatabase(DB)
  const a = await store.addBook(file('a.epub'), { title: 'A', author: 'Ann', cover: null })
  await new Promise(r => setTimeout(r, 5))
  const b = await store.addBook(file('b.epub'), { title: 'B', author: 'Bob', cover: null })

  const books = await store.listBooks()
  assert(books.length === 2, `listBooks length ${books.length}`)
  assert(books[0].id === b, 'newest first')
  assert(!('file' in books[0]), 'listBooks must not include file')

  await store.saveProgress(a, 'epubcfi(/6/4!/2)')
  const got = await store.getBook(a)
  assert(got.cfi === 'epubcfi(/6/4!/2)', `cfi ${got.cfi}`)
  assert(got.file instanceof Blob, 'getBook returns the file')

  // Saving a position must not rewrite the record that holds the EPUB file.
  const raw = await new Promise((res, rej) => {
    const r = indexedDB.open(DB)
    r.onsuccess = () => {
      const g = r.result.transaction('books').objectStore('books').get(a)
      g.onsuccess = () => { r.result.close(); res(g.result) }
      g.onerror = () => rej(g.error)
    }
    r.onerror = () => rej(r.error)
  })
  assert(!raw.cfi, 'saveProgress rewrote the book record (with its file)')

  const h1 = await store.addHighlight(a, 'epubcfi(/6/4!/2,/1:0,/1:5)', 'Call me')
  await store.addHighlight(a, 'epubcfi(/6/6!/2,/1:0,/1:5)', 'Ishmael')
  await store.addHighlight(b, 'epubcfi(/6/4!/2,/1:0,/1:3)', 'other')
  assert(h1.id && h1.bookId === a && h1.text === 'Call me', 'addHighlight result')
  assert((await store.listHighlights(a)).length === 2, 'two highlights on A')

  await store.removeHighlight(h1.id)
  assert((await store.listHighlights(a)).length === 1, 'removeHighlight')

  await store.removeBook(a)
  assert(!(await store.getBook(a)), 'book A gone')
  assert((await store.listHighlights(a)).length === 0, 'A highlights gone')
  assert((await store.listHighlights(b)).length === 1, 'B highlight kept')

  // Upgrade from v1 (position stored on the book record) keeps the position.
  const OLD = DB + '-v1'
  await new Promise((res, rej) => {
    const r = indexedDB.open(OLD, 1)
    r.onupgradeneeded = () => {
      r.result.createObjectStore('books', { keyPath: 'id' }).put({ id: 'old', title: 'Old', file: new Blob(['x']), addedAt: 1, cfi: 'epubcfi(/6/8!/2)' })
      r.result.createObjectStore('highlights', { keyPath: 'id' }).createIndex('bookId', 'bookId')
    }
    r.onsuccess = () => { r.result.close(); res() }
    r.onerror = () => rej(r.error)
  })
  await store.closeDatabase()
  store.useDatabase(OLD)
  assert((await store.getBook('old')).cfi === 'epubcfi(/6/8!/2)', 'v1 position lost on upgrade')
  await store.closeDatabase()
  indexedDB.deleteDatabase(OLD)
  store.useDatabase(DB)

  out.textContent = 'PASS'
} catch (e) {
  out.textContent = 'FAIL: ' + e.message
} finally {
  store.closeDatabase?.()
  indexedDB.deleteDatabase(DB)
}
