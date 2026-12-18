import { makeBook } from '../vendor/foliate-js/view.js'
import { addBook, listBooks, removeBook } from './store.js'
import { metaText } from './meta.js'

const isEpubName = f => /\.epub$/i.test(f.name) || f.type === 'application/epub+zip'

// Reads title, author and cover; throws if the file isn't a readable EPUB.
const readMeta = async file => {
  if (!isEpubName(file)) throw new Error('not an EPUB')
  const book = await makeBook(file)
  if (!book?.sections?.length) throw new Error('no sections')
  const cover = await book.getCover?.().catch(() => null) ?? null
  return {
    title: metaText(book.metadata?.title) || file.name.replace(/\.epub$/i, ''),
    author: metaText(book.metadata?.author),
    cover,
  }
}

export async function showLibrary(container, { onOpen }) {
  container.innerHTML = `
    <header class="shelf-head">
      <h1>Library</h1>
      <label class="desk-btn">Add book
        <input type="file" accept=".epub,application/epub+zip" multiple hidden>
      </label>
    </header>
    <p class="msg" role="status" aria-live="polite"></p>
    <ul class="shelf"></ul>`
  const $ = s => container.querySelector(s)
  const shelf = $('.shelf'), msg = $('.msg')
  let urls = []
  let msgTimer

  const say = text => {
    msg.textContent = text
    clearTimeout(msgTimer)
    msgTimer = setTimeout(() => { msg.textContent = '' }, 5000)
  }

  const render = async () => {
    urls.forEach(URL.revokeObjectURL)
    urls = []
    const books = await listBooks()
    shelf.replaceChildren(...books.map(b => {
      const li = document.createElement('li')
      li.className = 'book-card'
      const open = document.createElement('button')
      open.className = 'cover'
      open.title = `Open ${b.title}`
      if (b.cover) {
        const img = document.createElement('img')
        img.src = URL.createObjectURL(b.cover)
        img.alt = ''
        urls.push(img.src)
        open.append(img)
      } else {
        open.classList.add('plate')
        open.innerHTML = '<span class="plate-title"></span><span class="plate-author"></span>'
        open.querySelector('.plate-title').textContent = b.title
        open.querySelector('.plate-author').textContent = b.author
      }
      open.addEventListener('click', () => onOpen(b.id))
      const meta = document.createElement('div')
      meta.className = 'card-meta'
      meta.innerHTML = '<span class="card-title"></span><span class="card-author"></span>'
      meta.querySelector('.card-title').textContent = b.title
      meta.querySelector('.card-author').textContent = b.author
      const remove = document.createElement('button')
      remove.className = 'remove'
      remove.textContent = 'Remove'
      remove.setAttribute('aria-label', `Remove ${b.title}`)
      remove.addEventListener('click', async () => {
        if (!confirm(`Remove "${b.title}" and its highlights?`)) return
        await removeBook(b.id)
        render()
      })
      li.append(open, meta, remove)
      return li
    }))
    if (!books.length) shelf.innerHTML = '<li class="empty">Add an EPUB to begin.</li>'
  }

  const add = async files => {
    const failed = []
    for (const file of files) {
      try {
        await addBook(file, await readMeta(file))
      } catch (e) {
        console.warn(file.name, e)
        failed.push(file.name)
      }
    }
    if (failed.length) say(`Couldn't open ${failed.join(', ')}: not a readable EPUB.`)
    render()
  }

  const input = $('input[type=file]')
  input.addEventListener('change', () => { add([...input.files]); input.value = '' })
  container.ondragover = e => e.preventDefault()
  container.ondrop = e => { e.preventDefault(); add([...e.dataTransfer.files]) }

  await render()
}
