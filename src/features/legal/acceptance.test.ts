import { test } from 'node:test'
import assert from 'node:assert/strict'
import { acceptanceAction, asVersion, legalCacheKey } from './acceptance.ts'
import { LEGAL_DOCS, LEGAL_VERSION, isLegalKind } from './legalText.ts'

test('aceite: já gravado na versão atual não pede de novo', () => {
  assert.equal(acceptanceAction({ current: 2, recorded: 2, metadata: null }), 'ok')
  assert.equal(acceptanceAction({ current: 2, recorded: 3, metadata: null }), 'ok')
})

test('aceite: marcado no cadastro e ainda não gravado só grava, sem pedir de novo', () => {
  assert.equal(acceptanceAction({ current: 1, recorded: null, metadata: 1 }), 'record')
})

test('aceite: versão antiga pede novo aceite', () => {
  assert.equal(acceptanceAction({ current: 2, recorded: 1, metadata: 1 }), 'needed')
  assert.equal(acceptanceAction({ current: 1, recorded: null, metadata: null }), 'needed')
})

test('aceite: lê versão de valor sem tipo', () => {
  assert.equal(asVersion(1), 1)
  assert.equal(asVersion('2'), 2)
  assert.equal(asVersion(0), null)
  assert.equal(asVersion('x'), null)
  assert.equal(asVersion(null), null)
  assert.equal(asVersion(1.5), null)
})

test('aceite: chave de cache é por usuário', () => {
  assert.notEqual(legalCacheKey('a'), legalCacheKey('b'))
})

test('texto legal: dois documentos, com seções e versão válida', () => {
  assert.ok(Number.isInteger(LEGAL_VERSION) && LEGAL_VERSION > 0)
  assert.equal(isLegalKind('termos'), true)
  assert.equal(isLegalKind('outro'), false)
  for (const kind of ['termos', 'privacidade'] as const) {
    const doc = LEGAL_DOCS[kind]
    assert.ok(doc.sections.length >= 8)
    for (const s of doc.sections) assert.ok(s.title && s.paragraphs.length > 0)
  }
})
