import { Overlayer } from '../vendor/foliate-js/overlayer.js'
import { addHighlight, listHighlights, removeHighlight } from './store.js'
import { wordAt, defineUrl } from './words.js'

const GOLD = '#d6aa3c' // opacity comes from --overlayer-highlight-opacity in manuscript.css

// Highlights (select → "Highlight", click one → "Remove") and Ctrl + click → Google definition.
export async function attachAnnotations({ view, bookId, signal }) {
  const byCfi = new Map((await listHighlights(bookId)).map(h => [h.cfi, h]))
  const bookEl = view.closest('.book')

  // One floating button, reused for "Highlight" and "Remove".
  const btn = document.createElement('button')
  btn.className = 'hl-btn'
  btn.hidden = true
  bookEl.append(btn)
  let action = null
  const hide = () => { btn.hidden = true; action = null }
  const showAt = (doc, range, label, fn) => {
    const r = range.getBoundingClientRect()
    const frame = doc.defaultView.frameElement.getBoundingClientRect()
    const book = bookEl.getBoundingClientRect()
    btn.textContent = label
    btn.hidden = false
    btn.style.left = `${frame.left + r.left + r.width / 2 - book.left}px`
    btn.style.top = `${Math.max(4, frame.top + r.top - book.top - btn.offsetHeight - 8)}px`
    action = fn
  }
  btn.addEventListener('click', async () => {
    const fn = action
    hide()
    await fn?.()
  })

  const draw = cfi => view.addAnnotation({ value: cfi })
  view.addEventListener('draw-annotation', e => e.detail.draw(Overlayer.highlight, { color: GOLD }))
  view.addEventListener('create-overlay', () => { for (const cfi of byCfi.keys()) draw(cfi) })
  for (const cfi of byCfi.keys()) draw(cfi) // the first section is already on screen

  view.addEventListener('show-annotation', e => {
    const { value, range } = e.detail
    const h = byCfi.get(value)
    if (!h) return
    showAt(range.startContainer.ownerDocument, range, 'Remove', async () => {
      await view.deleteAnnotation({ value })
      await removeHighlight(h.id)
      byCfi.delete(value)
    })
  })

  view.addEventListener('relocate', hide)
  const onEsc = e => { if (e.key === 'Escape') hide() }
  window.addEventListener('keydown', onEsc, { signal })

  const setupSection = ({ doc, index }) => {
    doc.addEventListener('keydown', onEsc)

    // Capture phase on the frame's window runs before foliate's own click handlers
    // (links, "show-annotation"), so Ctrl + click does nothing but the lookup.
    doc.defaultView.addEventListener('click', e => {
      if (!e.ctrlKey) return
      e.preventDefault()
      e.stopImmediatePropagation()
      doc.getSelection().removeAllRanges()
      const caret = doc.caretRangeFromPoint(e.clientX, e.clientY)
      const node = caret?.startContainer
      const isHit = i => {
        if (i < 0 || i >= node.data.length) return false
        const r = doc.createRange()
        r.setStart(node, i)
        r.setEnd(node, i + 1)
        return [...r.getClientRects()].some(b =>
          e.clientX >= b.left && e.clientX <= b.right && e.clientY >= b.top && e.clientY <= b.bottom)
      }
      const word = node?.nodeType === Node.TEXT_NODE ? wordAt(node.data, caret.startOffset, isHit) : null
      if (word) window.open(defineUrl(word), '_blank', 'noopener')
    }, true)

    doc.addEventListener('pointerdown', e => { if (!e.ctrlKey) hide() })
    doc.addEventListener('pointerup', e => {
      if (e.ctrlKey) return
      setTimeout(() => { // let the selection settle
        const sel = doc.getSelection()
        if (sel.isCollapsed || !sel.toString().trim()) return
        const range = sel.getRangeAt(0).cloneRange()
        showAt(doc, range, 'Highlight', async () => {
          const cfi = view.getCFI(index, range)
          sel.removeAllRanges()
          if (byCfi.has(cfi)) return
          byCfi.set(cfi, await addHighlight(bookId, cfi, range.toString()))
          draw(cfi)
        })
      })
    })
  }
  view.addEventListener('load', e => setupSection(e.detail))
  // The reader has already loaded the opening section before we attach.
  for (const section of view.renderer.getContents()) if (section.doc) setupSection(section)
}
