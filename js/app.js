import { listBooks } from './store.js'
import { openReader } from './reader.js'
import { attachAnnotations } from './annotate.js'

// Temporary until the library shelf (Task 6): open the newest stored book.
const readerEl = document.getElementById('reader')
const [first] = await listBooks()
if (first) {
  document.getElementById('library').hidden = true
  readerEl.hidden = false
  window.reader = await openReader(readerEl, first.id, { onClose: r => r.close() })
  await attachAnnotations(window.reader)
}
