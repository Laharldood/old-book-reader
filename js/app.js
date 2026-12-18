import { showLibrary } from './library.js'
import { openReader } from './reader.js'
import { attachAnnotations } from './annotate.js'

const libraryEl = document.getElementById('library')
const readerEl = document.getElementById('reader')

const toLibrary = () => {
  readerEl.hidden = true
  libraryEl.hidden = false
  return showLibrary(libraryEl, { onOpen: toReader })
}

const toReader = async bookId => {
  libraryEl.hidden = true
  readerEl.hidden = false
  try {
    const reader = await openReader(readerEl, bookId, {
      onClose: r => { r.close(); toLibrary() },
    })
    await attachAnnotations(reader)
  } catch (e) {
    console.error(e)
    readerEl.innerHTML = ''
    await toLibrary()
  }
}

toLibrary()

navigator.serviceWorker?.register('./sw.js').catch(e => console.warn('offline support unavailable', e))
