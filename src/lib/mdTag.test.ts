import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyMdTags, daysBetweenDates, expectedMdTag, mdTagExplanation } from './calendar.ts'
import { categoryMaxAge, isOverCategoryAge, oldestBirthYear } from './athlete.ts'
import type { CalendarEvent } from '../types/index.ts'

const ev = (id: string, type: 'Jogo' | 'Treino', date: string, mdTag = '', opponent = ''): CalendarEvent => ({ id, type, title: id, date, opponent, location: '', mdTag })

test('jogo é sempre MD; treino conta os dias até o próximo jogo', () => {
  const events = [ev('j', 'Jogo', '2026-12-08'), ev('t6', 'Treino', '2026-12-02'), ev('t1', 'Treino', '2026-12-07')]
  assert.equal(expectedMdTag(events, events[0]), 'MD')
  assert.equal(expectedMdTag(events, events[1]), 'MD-6')
  assert.equal(expectedMdTag(events, events[2]), 'MD-1')
})

test('treino a mais de 7 dias do jogo, depois do jogo ou no dia do jogo fica sem etiqueta', () => {
  const events = [ev('j', 'Jogo', '2026-12-10'), ev('longe', 'Treino', '2026-12-01'), ev('depois', 'Treino', '2026-12-11'), ev('mesmo', 'Treino', '2026-12-10')]
  assert.equal(expectedMdTag(events, events[1]), '')
  assert.equal(expectedMdTag(events, events[2]), '')
  assert.equal(expectedMdTag(events, events[3]), '')
})

test('MD e MD-7 no mesmo dia não se contradizem: o dia do 1º jogo é MD e também 7 dias antes do 2º', () => {
  const events = [ev('j1', 'Jogo', '2026-12-01'), ev('j2', 'Jogo', '2026-12-08'), ev('t', 'Treino', '2026-12-01')]
  assert.equal(expectedMdTag(events, events[0]), 'MD')
  assert.equal(expectedMdTag(events, events[2]), 'MD-7')
})

test('com dois jogos, o treino usa o PRÓXIMO jogo', () => {
  const events = [ev('j1', 'Jogo', '2026-12-03'), ev('j2', 'Jogo', '2026-12-09'), ev('t', 'Treino', '2026-12-02')]
  assert.equal(expectedMdTag(events, events[2]), 'MD-1')
})

test('applyMdTags só mexe no que mudou e carimba updatedAt só nele', () => {
  const events = [ev('j', 'Jogo', '2026-12-08', 'MD'), ev('t', 'Treino', '2026-12-05', 'MD-7'), ev('ok', 'Treino', '2026-12-07', 'MD-1')]
  const next = applyMdTags(events, '2026-12-02T00:00:00.000Z')
  assert.equal(next[0], events[0])
  assert.equal(next[2], events[2])
  assert.equal(next[1].mdTag, 'MD-3')
  assert.equal(next[1].updatedAt, '2026-12-02T00:00:00.000Z')
})

test('mover ou apagar o jogo atualiza as etiquetas dos treinos', () => {
  const treino = ev('t', 'Treino', '2026-12-05', 'MD-3')
  assert.equal(applyMdTags([ev('j', 'Jogo', '2026-12-09', 'MD'), treino], 'x')[1].mdTag, 'MD-4')
  assert.equal(applyMdTags([treino], 'x')[0].mdTag, '')
})

test('explicação cita dias e jogo', () => {
  const events = [ev('j', 'Jogo', '2026-12-08', 'MD', 'Galícia'), ev('t', 'Treino', '2026-12-07')]
  assert.match(mdTagExplanation(events, events[1]), /MD-1: 1 dia antes do jogo de 08\/12 \(Galícia\)/)
  assert.match(mdTagExplanation([ev('t', 'Treino', '2026-12-07')], events[1]), /Sem etiqueta/)
})

test('daysBetweenDates', () => {
  assert.equal(daysBetweenDates('2026-12-01', '2026-12-08'), 7)
  assert.equal(daysBetweenDates('2026-12-08', '2026-12-01'), -7)
  assert.equal(daysBetweenDates('2026-02-28', '2026-03-01'), 1)
})

test('idade x categoria: vale o ano de nascimento', () => {
  const hoje = new Date(2026, 11, 2)
  assert.equal(categoryMaxAge('Sub-15'), 15)
  assert.equal(categoryMaxAge('Profissional'), null)
  assert.equal(oldestBirthYear('Sub-15', hoje), 2011)
  assert.equal(isOverCategoryAge({ age: '16', birthDate: '2010-03-15' }, 'Sub-15', hoje), true)
  assert.equal(isOverCategoryAge({ age: '15', birthDate: '2011-12-31' }, 'Sub-15', hoje), false)
  assert.equal(isOverCategoryAge({ age: '15', birthDate: '2011-01-01' }, 'Sub-15', hoje), false)
  assert.equal(isOverCategoryAge({ age: '14', birthDate: '2012-05-01' }, 'Sub-15', hoje), false)
  assert.equal(isOverCategoryAge({ age: '25', birthDate: '2001-05-01' }, 'Profissional', hoje), false)
})

test('idade x categoria sem data de nascimento usa a idade digitada', () => {
  const hoje = new Date(2026, 11, 2)
  assert.equal(isOverCategoryAge({ age: '16' }, 'Sub-15', hoje), true)
  assert.equal(isOverCategoryAge({ age: '15' }, 'Sub-15', hoje), false)
  assert.equal(isOverCategoryAge({ age: '' }, 'Sub-15', hoje), false)
})
