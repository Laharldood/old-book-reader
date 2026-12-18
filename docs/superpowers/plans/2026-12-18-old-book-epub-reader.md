# Old-Book EPUB Reader Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A browser-installable EPUB reader styled as an illuminated "Monastery Manuscript", with edge/arrow page turns, gold highlights and Ctrl + click Google definitions, published on GitHub Pages.

**Architecture:** Static site with no build step. The vendored **foliate-js** `<foliate-view>` parses and paginates EPUBs. Our ES modules add the manuscript look, the page-flip overlay, highlights, Ctrl + click lookup and a library shelf. Books, positions and highlights live in IndexedDB. A service worker makes it installable and usable offline.

**Tech Stack:** Plain HTML/CSS/ES modules; foliate-js (MIT, commit `78914aef4466eb960965702401634c2cb348e9b1`); IndexedDB; Service Worker + Web App Manifest; Node 26 `node --test` for pure helpers; GitHub Pages via `gh`.

**Spec:** `docs/superpowers/specs/2026-12-18-old-book-epub-reader-design.md`

## Global Constraints

- English only, left-to-right. No RTL handling.
- No build step, no npm dependencies at runtime. Tests use only `node:test` / `node:assert`.
- Look = Monastery Manuscript, as in option B of `.superpowers/brainstorm/*/content/book-style.html`: dark wood desk, cream vellum `#f7eed6 → #efe1bd`, double red border `#8a1c14`, red blackletter headings (UnifrakturMaguntia), body IM Fell English, blue `#1f3f7a` + gold `#c9a23a` illuminated capital.
- Highlight color: gold `rgba(214,170,60,.45)`.
- Definition URL: `https://www.google.com/search?q=` + `encodeURIComponent('define ' + word)`, opened in a new tab.
- Edge zones ≈ 10% of the book width on each side. A click elsewhere in the text never turns a page.
- Two pages when the reader area is ≥ 900 px wide, otherwise one.
- Fonts self-hosted in `fonts/` (OFL), no requests to Google Fonts.
- Every IndexedDB database / localStorage key is prefixed `oldbook-`.
- CSP meta tag, copied from foliate's `reader.html`: `default-src 'self' blob:; script-src 'self'; style-src 'self' blob: 'unsafe-inline'; img-src 'self' blob: data:; connect-src 'self' blob: data: *; frame-src blob: data:; object-src blob: data:; form-action 'none';` (blocks scripts inside books).
- Hosting: public repo `Laharldood/old-book-reader`, GitHub Pages from `main` / root → `https://laharldood.github.io/old-book-reader/`. All app URLs are relative so the `/old-book-reader/` path works.
- Use the full `gh` path in this session: `"C:\Program Files\GitHub CLI\gh.exe"`.

## Review Focus

1. **Ctrl + click on whitespace, punctuation or a number** → nothing opens (`wordAt` returns `null`). Pinned in Task 2.
2. **Ctrl + click on a word inside an existing highlight** → opens the definition, does not show "Remove". Pinned in Task 5.
3. **← / → pressed while text is selected** → no page turn, so the selection isn't lost. Pinned in Task 4.
4. **A book whose own CSS sets colors, fonts or a white background** → the manuscript look still wins. Pinned in Task 4 with the Gutenberg *Moby-Dick* EPUB, which ships its own CSS.
5. **Adding a non-EPUB or broken file** → a short message on the shelf, nothing stored, existing books untouched. Pinned in Task 6.

## File Structure

```
index.html              shell: desk, #library, #reader, CSP, loads js/app.js
css/manuscript.css      desk, book frame, edges, flip leaf, buttons, shelf (outer page)
js/app.js               switches library ⇄ reader, wires modules together
js/store.js             IndexedDB: books, progress, highlights
js/words.js             pure: wordAt(), defineUrl()
js/book-style.js        pure: bookCSS(fontSizePx, fontBase) → CSS injected into book iframes
js/reader.js            opens a book in <foliate-view>, layout, edges/keys, flip, font size, position
js/annotate.js          selection → Highlight button, Remove, Ctrl + click lookup
js/library.js           shelf: list, add (picker + drop), remove, open
sw.js                   network-first cache of the app shell
manifest.webmanifest    install metadata
icons/icon.svg, icons/icon-192.png, icons/icon-512.png
fonts/IMFellEnglish-Regular.ttf, fonts/IMFellEnglish-Italic.ttf, fonts/UnifrakturMaguntia-Book.ttf
vendor/foliate-js/      vendored copy at the pinned commit (with its LICENSE)
tests/words.test.mjs    node tests for words.js
tests/book-style.test.mjs node tests for book-style.js
tests/store.html        in-browser self-check for store.js (prints PASS/FAIL)
.gitignore              .superpowers/
```

---

### Task 1: Repo, vendored engine, fonts, empty desk

**Files:**
- Create: `.gitignore`, `index.html`, `css/manuscript.css`, `js/app.js`, `vendor/foliate-js/**`, `fonts/*.ttf`

**Interfaces:**
- Produces: `index.html` with `<main id="library">` and `<main id="reader" hidden>`; `css/manuscript.css` defines the `--vellum-1 #f7eed6`, `--vellum-2 #efe1bd`, `--rubric #8a1c14`, `--lapis #1f3f7a`, `--gold #c9a23a`, `--ink #2b1d0e` custom properties and the `@font-face` rules `IM Fell English` and `UnifrakturMaguntia`.

- [ ] **Step 1:** `git init -b main` in the project root, add `.gitignore` containing `.superpowers/`.
- [ ] **Step 2:** Vendor foliate-js at commit `78914aef…`: download the repo tarball with `gh api repos/johnfactotum/foliate-js/tarball/78914aef4466eb960965702401634c2cb348e9b1` into a new empty temp folder, extract, and copy everything except `reader.html`, `reader.js`, `ui/`, `tests/`, `rollup*`, `.github` into `vendor/foliate-js/`. Keep `LICENSE`.
- [ ] **Step 3:** Download the three fonts from `google/fonts` (`ofl/imfellenglish/IMFeENrm28P.ttf`, `ofl/imfellenglish/IMFeENit28P.ttf`, `ofl/unifrakturmaguntia/UnifrakturMaguntia-Book.ttf`) into `fonts/` with the names in File Structure, plus each family's `OFL.txt` as `fonts/OFL-<family>.txt`.
- [ ] **Step 4:** Write `index.html` (CSP from Global Constraints, `<link rel="manifest">`, `<script type="module" src="js/app.js">`) and `css/manuscript.css` with the desk background (wood stripes as in mockup B) and the custom properties above. `app.js` only logs `ready` for now.
- [ ] **Step 5: Verify:** serve the folder locally for development (`py -m http.server 8642` from the project root, dev only) and open `http://localhost:8642/` in the browser pane. Expected: full-window dark wood desk, no console errors, the `IM Fell English` font loaded (`document.fonts.check('16px "IM Fell English"')` → `true` after `document.fonts.ready`).
- [ ] **Step 6: Commit** `chore: scaffold reader with vendored foliate-js and fonts`.

### Task 2: Word lookup helpers

**Files:**
- Create: `js/words.js`
- Test: `tests/words.test.mjs`

**Interfaces:**
- Produces: `export function wordAt(text: string, offset: number): string | null` and `export function defineUrl(word: string): string`.

- [ ] **Step 1: Write the failing tests**

```js
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { wordAt, defineUrl } from '../js/words.js'

test('middle of a word', () => assert.equal(wordAt('Call me Ishmael.', 10), 'Ishmael'))
test('first and last letter', () => {
  assert.equal(wordAt('Call me', 0), 'Call')
  assert.equal(wordAt('Call me', 6), 'me')
})
test('keeps apostrophes and hyphens inside a word', () => {
  assert.equal(wordAt("the whale's sea-going ways", 7), "whale's")
  assert.equal(wordAt("the whale's sea-going ways", 14), 'sea-going')
})
test('curly apostrophe', () => assert.equal(wordAt('Ahab’s leg', 2), 'Ahab’s'))
test('trims trailing quote/dash punctuation', () => assert.equal(wordAt('"flourish," he', 3), 'flourish'))
test('null on whitespace, punctuation, digits', () => {
  assert.equal(wordAt('a  b', 2), null)
  assert.equal(wordAt('end. Next', 4), null)
  assert.equal(wordAt('year 1851', 6), null)
})
test('caret just after a word (click on its last letter) reads that word', () => {
  assert.equal(wordAt('sword', 5), 'sword')
  assert.equal(wordAt('end. Next', 3), 'end')
})
test('defineUrl', () => assert.equal(defineUrl("whale's"),
  'https://www.google.com/search?q=define%20whale\'s'))
```

- [ ] **Step 2:** Run `node --test tests/` → FAIL (module not found).
- [ ] **Step 3:** Implement both in `js/words.js`. A word is a run of Unicode letters (`\p{L}`), joined by a single `'`, `’` or `-` that has letters on both sides. If the character at `offset` is not part of a word, try `offset - 1` (a caret from clicking the right half of a word's last letter sits just after it); if neither is, return `null`. Digits are not letters.
- [ ] **Step 4:** Run `node --test tests/` → all PASS.
- [ ] **Step 5: Commit** `feat: word extraction and definition URL`.

### Task 3: Storage

**Files:**
- Create: `js/store.js`
- Test: `tests/store.html`

**Interfaces:**
- Produces (all async, DB name `oldbook-db`, version 1, stores `books` keyPath `id` and `highlights` keyPath `id` with index `bookId`):
  - `addBook(file: File, meta: {title: string, author: string, cover: Blob|null}): Promise<string>` returns the new id (`crypto.randomUUID()`); stores `{id, title, author, cover, file, addedAt, cfi: null}`
  - `listBooks(): Promise<Array<{id, title, author, cover, addedAt}>>` newest first, without `file`
  - `getBook(id): Promise<{id, title, author, cover, file, cfi} | undefined>`
  - `removeBook(id): Promise<void>` also deletes that book's highlights
  - `saveProgress(id, cfi: string): Promise<void>`
  - `addHighlight(bookId, cfi: string, text: string): Promise<{id, bookId, cfi, text, createdAt}>`
  - `listHighlights(bookId): Promise<Array<{id, bookId, cfi, text, createdAt}>>`
  - `removeHighlight(id): Promise<void>`

- [ ] **Step 1: Write the failing self-check** `tests/store.html`: a module script that uses a throwaway DB name (`store.js` exports `useDatabase(name)` for this) and asserts: add two books → `listBooks()` has 2, newest first, no `file` key; `saveProgress` then `getBook` returns the cfi; two highlights on book A, one on B → `listHighlights(A).length === 2`; `removeBook(A)` → `listHighlights(A)` empty and B's highlight still there. It deletes the throwaway DB at the end and writes `PASS` or `FAIL: <message>` into `<body>`.
- [ ] **Step 2:** Open `http://localhost:8642/tests/store.html` → shows `FAIL` (module missing).
- [ ] **Step 3:** Implement `js/store.js` (plain `indexedDB` with small promise wrappers; `useDatabase(name)` switches the name before first open).
- [ ] **Step 4:** Reload `tests/store.html` → `PASS`.
- [ ] **Step 5: Commit** `feat: IndexedDB store for books, progress and highlights`.

### Task 4: Reader: manuscript pages, page turns, flip, font size, position

**Files:**
- Create: `js/book-style.js`, `js/reader.js`, `tests/book-style.test.mjs`
- Modify: `css/manuscript.css`, `js/app.js`, `index.html`

**Interfaces:**
- Consumes: `getBook`, `saveProgress` (Task 3).
- Produces:
  - `export function bookCSS(fontSizePx: number, fontBase: string): string` (`fontBase` = absolute URL of `fonts/`, because book iframes are `blob:` documents).
  - `export async function openReader(container: HTMLElement, bookId: string, { onClose }): Promise<Reader>` where `Reader = { view: FoliateView, bookId: string, close(): void }`. It dispatches no app events itself; `annotate.js` attaches to `reader.view`.
  - `export function isSelecting(view): boolean` (true if any loaded section document has a non-collapsed selection).

- [ ] **Step 1: Write failing tests** `tests/book-style.test.mjs`: `bookCSS(18, 'https://x/fonts/')` contains `font-size: 18px`; contains `url("https://x/fonts/IMFellEnglish-Regular.ttf")` and `UnifrakturMaguntia-Book.ttf`; contains `!important` on `body` `color` and `background` (Review Focus 4); contains a `::first-letter` rule using `#1f3f7a` and `#c9a23a`; contains `h1, h2` with `#8a1c14`.
- [ ] **Step 2:** `node --test tests/` → book-style FAIL.
- [ ] **Step 3:** Implement `bookCSS`: `@font-face` for both fonts; `html, body { background: transparent !important; color: #2b1d0e !important; font-family: "IM Fell English", Georgia, serif !important; font-size: <n>px; line-height: 1.55 }`; `p { text-align: justify; hyphens: auto }`; `h1, h2, h3 { font-family: UnifrakturMaguntia, serif !important; color: #8a1c14 !important; text-align: center; font-weight: normal }`; illuminated capital: `:is(h1,h2,h3) + p::first-letter` (also `section > p:first-of-type::first-letter`) floated, ~3.2em, white on `#1f3f7a` with a 2px `#c9a23a` border; `a { color: inherit }`; `::selection { background: rgba(214,170,60,.35) }`.
- [ ] **Step 4:** `node --test tests/` → all PASS.
- [ ] **Step 5:** Implement `openReader`: build the book frame (cream pages with the double red border drawn by `manuscript.css` around `<foliate-view>`), `view.open(file)`, set renderer attributes `flow=paginated`, `gap=8%`, `margin=48px`, `max-column-count` = 2 or 1 by a `ResizeObserver` on the container (≥ 900 px → 2), `renderer.setStyles(bookCSS(size, new URL('fonts/', location).href))`, then `view.init({ lastLocation: book.cfi, showTextStart: !book.cfi })`. Page numbers: write `fraction`-based page labels into `renderer.feet` on `relocate`. Save `e.detail.cfi` with `saveProgress` on every `relocate`.
- [ ] **Step 6:** Edge zones: two absolutely positioned buttons (`.edge.prev` / `.edge.next`, 10% width, `cursor: w-resize` / `e-resize`, `aria-label` "Previous page" / "Next page") over the book's outer edges → `turn(-1|+1)`. Keys: `keydown` on `window` **and** on each section document (from the view's `load` event) → `ArrowLeft`/`ArrowRight` → `turn()`, ignored when `isSelecting(view)` (Review Focus 3).
- [ ] **Step 7:** Page flip in `turn(dir)`: a `.leaf` element (vellum gradient, no text) over the half of the book being turned, `transform-origin` at the spine, animated `rotateY(0 → ∓180deg)` with a growing shadow over 450 ms (`perspective: 1800px`); call `view.goLeft()` / `view.goRight()` at 225 ms. Ignore new turns until the animation ends. With `prefers-reduced-motion`, skip the leaf. In one-page mode the leaf covers the whole page and rotates from its inner edge.
- [ ] **Step 8:** Font size: small `A−` / `A+` controls in the reader's top corner next to "← Library", range 14–26 px, step 2, default 18, saved as `localStorage['oldbook-font-size']`, re-applied via `setStyles`.
- [ ] **Step 9: Verify** in the browser pane with Gutenberg *Moby-Dick* (`https://www.gutenberg.org/ebooks/2701.epub3.images`, saved in a new empty folder outside the repo): two-page spread with red blackletter chapter titles and a blue-and-gold first letter; book's own white background/colors are not visible; edge click and ←/→ flip with the leaf animation; a plain click in the text does not turn; narrowing the pane below 900 px shows one page; select text then press → → page does not turn; reload → same page.
- [ ] **Step 10: Commit** `feat: manuscript reader with page flips, font size and saved position`.

### Task 5: Highlights and Ctrl + click lookup

**Files:**
- Create: `js/annotate.js`
- Modify: `css/manuscript.css`, `js/app.js`

**Interfaces:**
- Consumes: `Reader` (Task 4), `addHighlight`, `listHighlights`, `removeHighlight` (Task 3), `wordAt`, `defineUrl` (Task 2), `Overlayer` from `vendor/foliate-js/overlayer.js`.
- Produces: `export function attachAnnotations(reader: Reader): Promise<void>`.

- [ ] **Step 1:** On attach, load `listHighlights(bookId)` into a `Map` keyed by cfi. On view `create-overlay` → `view.addAnnotation({ value: cfi })` for each saved highlight (foliate resolves which section). On `draw-annotation` → `draw(Overlayer.highlight, { color: 'rgba(214,170,60,.45)' })`.
- [ ] **Step 2:** On view `load` (`{doc, index}`): on `doc.defaultView` add a **capture-phase** `click` listener: if `e.ctrlKey`, get `doc.caretRangeFromPoint(e.clientX, e.clientY)`; if its node is a text node, `wordAt(node.data, offset)`; if a word, `window.open(defineUrl(word), '_blank', 'noopener')`; in all Ctrl cases call `preventDefault()` and `stopImmediatePropagation()` so foliate's link and `show-annotation` handlers never run (Review Focus 2) and clear the selection.
- [ ] **Step 3:** Selection → Highlight: on `doc` `pointerup` without Ctrl, if the selection is non-collapsed and has non-whitespace text, show one floating `.hl-btn` ("Highlight", gold) positioned above the range: range rect + `doc.defaultView.frameElement.getBoundingClientRect()`. Click → `cfi = view.getCFI(index, range)`, `addHighlight(bookId, cfi, text)`, `view.addAnnotation({ value: cfi })`, clear selection, hide button. Hide the button on page turn, Escape or click elsewhere.
- [ ] **Step 4:** Remove: on view `show-annotation` (`{value, range}`), show the same floating button reading "Remove" at that range; click → `view.deleteAnnotation({ value })`, `removeHighlight(id)`.
- [ ] **Step 5: Verify** in the browser pane: highlight a phrase → gold; turn away and back → still gold; reload → still gold; click it → "Remove" → gone after reload; Ctrl + click "Ishmael" → new tab with `define Ishmael`; Ctrl + click a space or a period → nothing; Ctrl + click a word inside a highlight → definition tab, no "Remove"; Ctrl + click near the page edge inside the text → no page turn.
- [ ] **Step 6: Commit** `feat: gold highlights and ctrl+click definitions`.

### Task 6: Library shelf

**Files:**
- Create: `js/library.js`
- Modify: `css/manuscript.css`, `js/app.js`, `index.html`

**Interfaces:**
- Consumes: `addBook`, `listBooks`, `removeBook` (Task 3); `makeBook` from `vendor/foliate-js/view.js` for reading metadata (`book.metadata.title`, `book.metadata.author`, `book.getCover?.()`); `openReader` (Task 4); `attachAnnotations` (Task 5).
- Produces: `export async function showLibrary(container: HTMLElement, { onOpen(bookId: string) }): Promise<void>`.

- [ ] **Step 1:** Render the shelf on the desk: a heading "Library" in UnifrakturMaguntia, an "Add book" button (`<input type=file accept=".epub,application/epub+zip">`), and one cover per book (cover image, or a vellum plate with title/author when there is none), with a small "Remove" control asking `confirm('Remove "<title>" and its highlights?')`. Empty state: "Add an EPUB to begin."
- [ ] **Step 2:** Adding (picker or a file dropped anywhere on the shelf): for each file, `makeBook(file)` inside try/catch; on failure or a non-EPUB type show "Couldn't open <name>: not a readable EPUB." for 5 s and store nothing (Review Focus 5). Titles/authors may be strings, language maps or arrays: flatten to the first English or first value.
- [ ] **Step 3:** `app.js`: start on the library; `onOpen` → hide library, `openReader` + `attachAnnotations`; reader's "← Library" → `reader.close()` and show library again.
- [ ] **Step 4: Verify:** add *Moby-Dick* → cover appears; add a renamed `.txt` as `.epub` → message, shelf unchanged; open → resumes at last page; remove → gone, and its highlights are gone (check with DevTools IndexedDB or `listHighlights` in the console).
- [ ] **Step 5: Commit** `feat: library shelf`.

### Task 7: Install, offline, publish

**Files:**
- Create: `manifest.webmanifest`, `sw.js`, `icons/icon.svg`, `icons/icon-192.png`, `icons/icon-512.png`
- Modify: `index.html`, `js/app.js`

**Interfaces:**
- Consumes: everything above.
- Produces: the live site.

- [ ] **Step 1:** `manifest.webmanifest`: `name` "Old Book Reader", `short_name` "Old Book", `start_url` "./", `scope` "./", `display` "standalone", `background_color` "#3b2616", `theme_color` "#3b2616", icons 192/512 PNG + SVG. Icon: a blue-and-gold illuminated "B" on vellum (SVG); render the PNGs from the SVG with headless Edge (`msedge --headless --screenshot=… --window-size=512,512 icons/icon.svg`) or any available tool.
- [ ] **Step 2:** `sw.js`: on install, cache the app shell (every file in File Structure except `tests/` and `docs/`) under `oldbook-v1`; on fetch of same-origin GETs, network-first, falling back to cache; on activate, delete other `oldbook-*` caches. `app.js` registers `./sw.js`.
- [ ] **Step 3: Verify locally:** in the browser pane at `http://localhost:8642/`, `navigator.serviceWorker.controller` is set after reload; DevTools Application → Manifest shows no installability errors.
- [ ] **Step 4: Publish:** `gh repo create Laharldood/old-book-reader --public --source . --push`, then enable Pages from `main` / root: `gh api -X POST repos/Laharldood/old-book-reader/pages -f "source[branch]=main" -f "source[path]=/"`. Wait for the build (`gh api repos/Laharldood/old-book-reader/pages/builds/latest --jq .status` → `built`).
- [ ] **Step 5: Verify live:** `https://laharldood.github.io/old-book-reader/` loads the shelf with fonts and no console errors; adding a book and Ctrl + click work there; the browser offers **Install app**.
- [ ] **Step 6: Commit/push** any fixes; tell the user how to install (Edge menu → Apps → Install this site as an app).
