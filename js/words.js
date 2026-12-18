// A word: letters, optionally joined by a single apostrophe or hyphen ("whale's", "sea-going").
const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu

const wordCovering = (text, pos) => {
  for (const m of text.matchAll(WORD))
    if (m.index <= pos && pos < m.index + m[0].length) return m[0]
  return null
}

// The word at a caret offset. A caret placed by clicking the right half of a
// word's last letter sits just after it, so also try the character before.
// isHit(i) says whether character i is really under the pointer; without it,
// a click on the space after a word (or blank space past a line) would match.
export const wordAt = (text, offset, isHit = () => true) =>
  (isHit(offset) ? wordCovering(text, offset) : null) ??
  (isHit(offset - 1) ? wordCovering(text, offset - 1) : null)

export const defineUrl = word =>
  'https://www.google.com/search?q=' + encodeURIComponent('define ' + word)
