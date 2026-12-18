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
