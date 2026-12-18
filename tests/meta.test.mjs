import { test } from 'node:test'
import assert from 'node:assert/strict'
import { metaText } from '../js/meta.js'

test('plain string', () => assert.equal(metaText('Moby-Dick'), 'Moby-Dick'))
test('language map prefers English', () => assert.equal(metaText({ ja: '草枕', en: 'Kusamakura' }), 'Kusamakura'))
test('language map without English uses the first value', () => assert.equal(metaText({ fr: 'Le Rouge' }), 'Le Rouge'))
test('contributor object uses its name', () => assert.equal(metaText({ name: 'Herman Melville' }), 'Herman Melville'))
test('contributor name can itself be a language map', () => assert.equal(metaText({ name: { en: 'Leo Tolstoy' } }), 'Leo Tolstoy'))
test('arrays join with commas', () => assert.equal(metaText(['A', { name: 'B' }]), 'A, B'))
test('missing → empty string', () => {
  assert.equal(metaText(undefined), '')
  assert.equal(metaText(null), '')
})
