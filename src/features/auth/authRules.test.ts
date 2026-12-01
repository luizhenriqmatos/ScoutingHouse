import { test } from 'node:test'
import assert from 'node:assert/strict'
import { MIN_PASSWORD, validateSignup } from './authRules.ts'

const ok = { name: 'Marcos Teixeira', email: 'marcos@clube.com', password: 'senha-forte-1', confirm: 'senha-forte-1', accepted: true }

test('cadastro: dados completos e aceite marcado passam', () => {
  assert.deepEqual(validateSignup(ok), {})
})

test('cadastro: sem aceite dos Termos não envia', () => {
  assert.ok(validateSignup({ ...ok, accepted: false }).accepted)
})

test('cadastro: senha curta, senhas diferentes, e-mail e nome inválidos', () => {
  assert.ok(validateSignup({ ...ok, password: 'a'.repeat(MIN_PASSWORD - 1), confirm: 'a'.repeat(MIN_PASSWORD - 1) }).password)
  assert.ok(validateSignup({ ...ok, confirm: 'outra-coisa' }).confirm)
  assert.ok(validateSignup({ ...ok, email: 'sem-arroba' }).email)
  assert.ok(validateSignup({ ...ok, name: ' ab ' }).name)
})

test('cadastro: espaços em volta do e-mail não invalidam', () => {
  assert.deepEqual(validateSignup({ ...ok, email: '  marcos@clube.com ' }), {})
})
