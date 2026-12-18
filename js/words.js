// A word: letters, optionally joined by a single apostrophe or hyphen ("whale's", "sea-going").
const WORD = /\p{L}+(?:['’-]\p{L}+)*/gu

const wordCovering = (text, pos) => {
  for (const m of text.matchAll(WORD))
    if (m.index <= pos && pos < m.index + m[0].length) return m[0]
  return null
}

// The word at a caret offset. A caret placed by clicking the right half of a
// word's last letter sits just after it, so fall back to the character before.
export const wordAt = (text, offset) =>
  wordCovering(text, offset) ?? wordCovering(text, offset - 1)

export const defineUrl = word =>
  'https://www.google.com/search?q=' + encodeURIComponent('define ' + word)
