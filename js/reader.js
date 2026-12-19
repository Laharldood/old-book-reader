import '../vendor/foliate-js/view.js'
import { getBook, saveProgress } from './store.js'
import { bookCSS, nextFont, validFont } from './book-style.js'

const FONT_KEY = 'oldbook-font-size', FONT_NAME_KEY = 'oldbook-font'
const FONT_MIN = 14, FONT_MAX = 26, FONT_DEFAULT = 18
const TWO_PAGE_MIN_WIDTH = 900
const FLIP_MS = 450

const fontBase = () => new URL('fonts/', document.baseURI).href
const savedFontSize = () => {
  const n = parseInt(localStorage.getItem(FONT_KEY))
  return n >= FONT_MIN && n <= FONT_MAX ? n : FONT_DEFAULT
}

// True when any visible section has a non-empty text selection.
export const isSelecting = view => view.renderer.getContents()
  .some(({ doc }) => doc && !doc.getSelection().isCollapsed)

export async function openReader(container, bookId, { onClose }) {
  const book = await getBook(bookId)
  if (!book) throw new Error('Book not found')

  container.innerHTML = `
    <nav class="reader-bar">
      <button class="back">← Library</button>
      <span class="title"></span>
      <button class="font-name" title="Change font"></button>
      <button class="font-dec" aria-label="Smaller text">A−</button>
      <button class="font-inc" aria-label="Larger text">A+</button>
    </nav>
    <div class="book-wrap">
      <div class="book">
        <div class="pages"></div>
        <div class="leaf" hidden></div>
        <button class="edge prev" aria-label="Previous page"></button>
        <button class="edge next" aria-label="Next page"></button>
      </div>
    </div>`
  const $ = s => container.querySelector(s)
  $('.title').textContent = book.title
  const bookEl = $('.book'), leaf = $('.leaf')

  // Every window-level listener of this reader (and of annotate.js) uses this
  // signal, so closing the book removes them all.
  const lifetime = new AbortController()
  const { signal } = lifetime
  const view = document.createElement('foliate-view')
  $('.pages').append(view)
  const destroy = () => {
    lifetime.abort()
    view.close?.()
    view.book?.destroy?.() // frees the zip reader and cached resources
    container.innerHTML = ''
  }
  try {
    await view.open(book.file)
  } catch (e) {
    destroy()
    throw e
  }
  const r = view.renderer
  r.setAttribute('flow', 'paginated')
  r.setAttribute('gap', '12%')
  r.setAttribute('margin', '44px')

  let fontSize = savedFontSize()
  let font = validFont(localStorage.getItem(FONT_NAME_KEY))
  const applyStyles = () => {
    r.setStyles(bookCSS(fontSize, fontBase(), font))
    $('.font-name').textContent = font
    $('.font-name').setAttribute('aria-label', `Font: ${font}. Change font`)
  }
  applyStyles()

  // Two pages when wide enough, otherwise one. Each text column is exactly one
  // drawn page wide, so the columns line up with the vellum pages and spine.
  const layout = () => {
    const two = container.clientWidth >= TWO_PAGE_MIN_WIDTH
    bookEl.classList.toggle('single', !two)
    const cols = two ? 2 : 1
    if (r.getAttribute('max-column-count') !== String(cols)) r.setAttribute('max-column-count', cols)
    const inline = Math.ceil(bookEl.clientWidth / cols) + 'px'
    if (r.getAttribute('max-inline-size') !== inline) r.setAttribute('max-inline-size', inline)
  }
  const resizer = new ResizeObserver(layout)
  resizer.observe(container)
  resizer.observe(bookEl)
  layout()

  // Page turn with a paper leaf sweeping across the spine; the page changes mid-flip.
  let flipping = false
  const clearSelections = () => r.getContents()
    .forEach(({ doc }) => doc?.getSelection().removeAllRanges())
  const turn = async dir => {
    if (flipping) return
    // A selection left on the old page would otherwise keep blocking the arrow keys.
    const go = () => { clearSelections(); return dir > 0 ? view.goRight() : view.goLeft() }
    if (matchMedia('(prefers-reduced-motion: reduce)').matches) return go()
    flipping = true
    const single = bookEl.classList.contains('single')
    leaf.className = 'leaf ' + (single ? 'whole' : dir > 0 ? 'right' : 'left')
    leaf.hidden = false
    const end = dir > 0 ? -180 : 180
    const anim = leaf.animate([
      { transform: 'rotateY(0deg)', boxShadow: '0 0 0 rgba(0,0,0,0)' },
      { transform: `rotateY(${end / 2}deg)`, boxShadow: '0 0 40px rgba(0,0,0,.45)', offset: .5 },
      { transform: `rotateY(${end}deg)`, boxShadow: '0 0 0 rgba(0,0,0,0)' },
    ], { duration: FLIP_MS, easing: 'ease-in-out' })
    setTimeout(go, FLIP_MS / 2)
    // Animations pause in a hidden window; the timer makes sure a flip always ends.
    await Promise.race([anim.finished.catch(() => {}), new Promise(r => setTimeout(r, FLIP_MS + 50))])
    anim.cancel()
    leaf.hidden = true
    flipping = false
  }

  const onKey = e => {
    if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return
    if (e.ctrlKey || e.altKey || e.metaKey || isSelecting(view)) return
    e.preventDefault()
    turn(e.key === 'ArrowRight' ? 1 : -1)
  }
  window.addEventListener('keydown', onKey, { signal })
  view.addEventListener('load', e => e.detail.doc.addEventListener('keydown', onKey))

  $('.edge.prev').addEventListener('click', () => turn(-1))
  $('.edge.next').addEventListener('click', () => turn(1))

  const setFont = n => {
    fontSize = Math.min(FONT_MAX, Math.max(FONT_MIN, n))
    localStorage.setItem(FONT_KEY, fontSize)
    applyStyles()
  }
  $('.font-name').addEventListener('click', () => {
    font = nextFont(font)
    localStorage.setItem(FONT_NAME_KEY, font)
    applyStyles()
  })
  $('.font-dec').addEventListener('click', () => setFont(fontSize - 2))
  $('.font-inc').addEventListener('click', () => setFont(fontSize + 2))

  // Footer numbers are foliate "locations" (about 1,500 characters each), not printed pages.
  view.addEventListener('relocate', e => {
    const { cfi, location } = e.detail
    if (cfi) saveProgress(bookId, cfi)
    const feet = r.feet ?? []
    if (location && feet.length) {
      feet[0].textContent = location.current + 1
      if (feet.length > 1) feet[feet.length - 1].textContent = location.next ?? ''
    }
  })

  // Links out of the book open without access back to this window.
  view.addEventListener('external-link', e => {
    e.preventDefault()
    window.open(e.detail.href_, '_blank', 'noopener')
  })

  try {
    await view.init({ lastLocation: book.cfi, showTextStart: !book.cfi })
  } catch (e) {
    resizer.disconnect()
    destroy()
    throw e
  }

  const reader = {
    view, bookId, signal,
    turn,
    close() {
      resizer.disconnect()
      destroy()
    },
  }
  $('.back').addEventListener('click', () => onClose(reader))
  return reader
}
