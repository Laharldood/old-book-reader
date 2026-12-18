# Old-Book EPUB Reader: Design

Date: 2026-12-18 · Status: draft, awaiting approval

## Intent

A personal EPUB reader for one person on a Windows PC that feels like reading an old illuminated manuscript rather than a modern app. Reading is the core. The user also wants two word tools: highlighting passages, and Ctrl + click on a word to look up its definition on Google.

It is phase 1 of a larger idea. Phase 2 (not built now) adds a synced audiobook (sentence highlighting while the narration plays) and background music that matches the scenes. Phase 1 must not make phase 2 hard.

## Goals (phase 1)

1. Open EPUB files and read them as a two-page spread styled as **Monastery Manuscript** (style B from the mockups, chosen by the user).
2. Turn pages by clicking the left or right edge of the book, or with the ← / → keys, using a paper page-turn animation.
3. Select text and highlight it in gold. Highlights persist per book.
4. Ctrl + click a word to open `https://www.google.com/search?q=define+<word>` in a new browser tab.
5. Remember the books added and the last reading position in each.

## Non-goals (phase 1)

- Audiobook sync and background music (phase 2; see "Leave room for phase 2").
- Arabic or any right-to-left text (user said English only).
- DRM-protected EPUBs, PDF, MOBI.
- Sync between devices, accounts, cloud storage.
- Notes on highlights, highlight colors other than gold, export of highlights.
- Font-size/theme settings screens (one fixed look; see "Builder's calls").

## Anti-goals (would be a failure even if it "works")

- Looks like a generic web reader with a beige background. The manuscript look is the point.
- A click in the text accidentally turns the page, or Ctrl + click also creates a highlight or turns a page.
- Highlights or the reading position are lost after closing the app.
- Copies the art of the game in the user's reference screenshot. Use only free or self-made assets.

## Constraints

- Windows 11, used in Edge or Chrome.
- Runs as a web app installable from the browser (Install app → own window, Start-menu icon).
- Installable web apps must be served over https or from `localhost`; GitHub Pages provides https.
- Books are the user's own files and stay on the PC (browser storage), never uploaded.
- Fonts used in the mockup come from Google Fonts; bundle them locally so the reader works offline.

## Approaches considered

| | Approach | Trade-off |
|---|---|---|
| **A (picked)** | Web app in the browser, installable as an app, EPUB engine **foliate-js** | Least code, no build tools, Ctrl + click → Google is natural, web audio suits phase 2. Can't double-click an `.epub` in Explorer; books are added inside the app. |
| B | Same reader wrapped in Electron as a real `.exe` | File associations and offline by default, but ~100 MB and a build step. Can be done later by reusing A's code. |
| C | Native app (Python / C#) | Still needs an embedded web view to render EPUB properly; more work, same result. Rejected. |

The user picked A. B remains the upgrade path.

## Decided with the user

- **Look: Monastery Manuscript.** The open book lies on a dark wooden desk. Pages are cream vellum with a soft shadow at the spine. Each page has a double red ruled border. Chapter titles use red blackletter (UnifrakturMaguntia). Body text uses IM Fell English. Each chapter opens with a blue-and-gold illuminated capital. Page numbers sit at the bottom center. The reference mockup is `.superpowers/brainstorm/*/content/book-style.html`, option B.
- **Page turning:** a click on a thin edge zone (about 10% of the book's width) on each side, with the cursor changing to an arrow there, or the ← / → keys. A click elsewhere in the text never turns the page.
- **Page-turn animation:** a paper curl/flip. The user liked this suggestion.
- **Highlight:** gold.
- **Ctrl + click on a word:** opens the Google definition search for that single word. Nothing else happens.
- **Phase 2 comes later:** audiobook sync and scene music.

## Design

### Pieces

- `index.html`: the whole reader UI (desk, book, library).
- `foliate-js` (vendored copy, no build): parses EPUB and paginates. It renders each section in an iframe, so the manuscript styles are injected into those iframes.
- `manuscript.css`: desk, book frame, and the in-page styles (borders, fonts, illuminated first letter, heading style).
- `store.js`: IndexedDB with two stores: `books` (the EPUB file as a Blob plus title, author, cover and last position) and `highlights` (book id, CFI range, text, created date).
- `manifest.webmanifest` + `sw.js`: make it installable and work offline (cache the app's own files and fonts).
- No launcher script: the app is served by GitHub Pages (see Hosting).

### Screens

1. **Library (shelf):** covers of added books on the same wooden desk. Buttons: "Add book" (file picker, also accepts drag-and-drop of `.epub`), and remove a book. Click a cover to open it at its last position.
2. **Reader:** the two-page spread. A small, quiet control (top corner) goes back to the library. Nothing else on screen.

### Behaviour

- **Two-page spread:** foliate paginated mode with two columns. If the window is too narrow for two readable pages (under about 900 px wide), show one page.
- **Manuscript styling inside the book:** inject CSS into each section's iframe: body font, justified text, the red heading style for `h1`/`h2`, and the illuminated capital via `::first-letter` on the first paragraph after a chapter heading. Publisher CSS that fights the look (fonts, colors, backgrounds) is overridden.
- **Edge zones and keys:** overlays on the book's outer edges call previous/next page. ← / → do the same. Ignore key presses while a text selection is active.
- **Page-turn animation:** play a flip/curl effect over the spread while foliate moves to the next page. If a true curl is too heavy, fall back to a page-slide with a shadow (builder's call, mention which in the handoff).
- **Highlighting:** after the user selects text with the mouse (no Ctrl), show a small gold "Highlight" button next to the selection. Click it to save the highlight (CFI range) and draw it. Click an existing highlight to show "Remove".
- **Ctrl + click:** in each section's document, on `click` with Ctrl held: find the word under the pointer (`caretRangeFromPoint`, then expand to letters, apostrophes and hyphens), trim punctuation, and `window.open` the Google URL. Call `preventDefault` so no selection, highlight or page turn happens. If no word is under the pointer, do nothing.
- **Position:** save the current location (CFI) on every page turn. Reopening a book goes there.

### Leave room for phase 2

- Keep foliate-js, which (per its docs) supports EPUB 3 read-along audio. Verify this before phase 2 relies on it.
- Keep the reader's page navigation in one place, so audio playback can drive page turns later.
- No audio code in phase 1.

## Builder's calls (made by Claude, open to the user's correction)

- One fixed look with no settings screen. A font-size + / − control is the only exception, because ebook text sizes vary a lot. Its value is saved.
- A library shelf screen rather than "open a file each time", so the position and highlights belong to a book the app remembers.
- Books are stored inside the browser (IndexedDB), so clearing the browser's site data deletes them and their highlights. The user keeps their original `.epub` files.
- Desk texture, vellum and illuminated capitals are made with CSS (no image downloads), like the mockup.
- Testing: a few small checks for the pure helpers (word extraction for Ctrl + click, Google URL building), plus a manual walkthrough with a public-domain EPUB (for example *Moby-Dick* from Project Gutenberg).

## Hosting (user's choice: GitHub Pages)

The user did not want to run anything on their PC as a server. The app's files go in a **public** GitHub repository under the user's account (`Laharldood`), published with GitHub Pages at `https://laharldood.github.io/<repo>/`. The user opens that address in Edge once and clicks **Install app**. After that it opens from the Start menu and works offline (service worker). App updates arrive by pushing to the repo; the installed app picks them up the next time it opens online.

- The app's **code** is public. **Books and highlights are never uploaded**: they stay in the browser's storage on the PC.
- Browser storage belongs to the `laharldood.github.io` address. Any other Pages site the user publishes later shares that address, so keep storage names prefixed (`oldbook-…`) to avoid clashes.
- Rejected: local server (user did not want it), single HTML file opened directly, Neutralinojs/Electron `.exe` (build step).

## Left to the builder

- Exact animation technique for the page curl.
- Exact layout and sizing of the library shelf.
- Exact foliate-js version and how it is vendored.
