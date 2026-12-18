import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookCSS } from '../js/book-style.js'

const css = bookCSS(18, 'https://x/fonts/')

test('font size', () => assert.match(css, /font-size:\s*18px/))
test('fonts load from the absolute font base', () => {
  assert.ok(css.includes('url("https://x/fonts/OpenDyslexic-Regular.woff2")'))
  assert.ok(css.includes('url("https://x/fonts/OpenDyslexic-Bold.woff2")'))
  assert.ok(css.includes('url("https://x/fonts/UnifrakturMaguntia-Book.ttf")'))
})
test('paragraphs are left-aligned, not justified or hyphenated (dyslexia-friendly)', () => {
  assert.match(css, /p\s*\{[^}]*text-align:\s*left\s*!important/)
  assert.match(css, /p\s*\{[^}]*hyphens:\s*manual\s*!important/)
})
test('preformatted text (poems) wraps instead of spilling into the next page', () =>
  assert.match(css, /pre[^{]*\{[^}]*white-space:\s*pre-wrap\s*!important[^}]*text-align:\s*left\s*!important/))
test('body text is OpenDyslexic', () => assert.match(css, /font-family:\s*"OpenDyslexic"[^;]*!important/))
test("book's own colors and background are overridden", () => {
  assert.match(css, /color:\s*#2b1d0e\s*!important/)
  assert.match(css, /background:\s*transparent\s*!important/)
})
test('illuminated capital in lapis and gold', () => {
  const rule = css.slice(css.indexOf('::first-letter'))
  assert.ok(rule.includes('#1f3f7a') && rule.includes('#c9a23a'))
})
test('red headings', () => assert.match(css, /h1,\s*h2[^{]*\{[^}]*#8a1c14/))
