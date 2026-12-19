import { test } from 'node:test'
import assert from 'node:assert/strict'
import { existsSync, readFileSync } from 'node:fs'
import { bookCSS, FONTS, nextFont, validFont } from '../js/book-style.js'

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8')

test('three fonts, OpenDyslexic first', () =>
  assert.deepEqual(FONTS, ['OpenDyslexic', 'Atkinson Hyperlegible', 'Lexend']))
test('the button cycles through every font and back', () =>
  assert.deepEqual(FONTS.map(nextFont), ['Atkinson Hyperlegible', 'Lexend', 'OpenDyslexic']))
test('a missing or unknown saved font falls back to OpenDyslexic', () => {
  assert.equal(validFont(null), 'OpenDyslexic')
  assert.equal(validFont('Comic Sans'), 'OpenDyslexic')
  assert.equal(validFont('Lexend'), 'Lexend')
})
for (const font of FONTS) test(`${font}: used for body text, files exist and work offline`, () => {
  const css = bookCSS(18, 'fonts/', font)
  assert.match(css, new RegExp(`body \\{[^}]*font-family: "${font}"[^;]*!important`))
  const files = [...css.matchAll(/url\("([^"]+)"\)/g)].map(m => m[1])
  assert.ok(files.length >= 3)
  for (const f of files) {
    assert.ok(existsSync(new URL('../' + f, import.meta.url)), f + ' missing')
    assert.ok(sw.includes(`'${f}'`), f + ' not saved for offline use')
  }
})
