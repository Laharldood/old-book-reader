import { test } from 'node:test'
import assert from 'node:assert/strict'
import { bookCSS } from '../js/book-style.js'

const css = bookCSS(18, 'https://x/fonts/')

test('font size', () => assert.match(css, /font-size:\s*18px/))
test('fonts load from the absolute font base', () => {
  assert.ok(css.includes('url("https://x/fonts/IMFellEnglish-Regular.ttf")'))
  assert.ok(css.includes('url("https://x/fonts/UnifrakturMaguntia-Book.ttf")'))
})
test("book's own colors and background are overridden", () => {
  assert.match(css, /color:\s*#2b1d0e\s*!important/)
  assert.match(css, /background:\s*transparent\s*!important/)
})
test('illuminated capital in lapis and gold', () => {
  const rule = css.slice(css.indexOf('::first-letter'))
  assert.ok(rule.includes('#1f3f7a') && rule.includes('#c9a23a'))
})
test('red headings', () => assert.match(css, /h1,\s*h2[^{]*\{[^}]*#8a1c14/))
