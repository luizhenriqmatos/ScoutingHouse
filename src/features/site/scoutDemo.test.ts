import test from 'node:test'
import assert from 'node:assert/strict'
import {scoutDemoState} from './scoutDemo.ts'
test('demo utiliza contagem do scout: gol entra no alvo e no total uma única vez',()=>{
 const first=scoutDemoState(0);assert.equal(first.stats.accuratePasses,6);assert.equal(first.stats.wrongPasses,2);assert.equal(first.stats.shots,1);assert.equal(first.stats.goalsFor,0)
 const pass=scoutDemoState(1);assert.equal(pass.stats.accuratePasses,7);assert.equal(pass.stats.shots,1)
 const shot=scoutDemoState(2);assert.equal(shot.stats.shots,2);assert.equal(shot.stats.shotsOnTarget,1)
 const end=scoutDemoState(3);assert.equal(end.stats.goalsFor,1);assert.equal(end.stats.goalsAgainst,0);assert.equal(end.stats.shots,3);assert.equal(end.stats.shotsOnTarget,2);assert.equal(end.complete,true)
 assert.equal(scoutDemoState(0).stats.goalsFor,0)
})
test('limita a sequência e não acumula eventos quando reavaliada',()=>{
 assert.deepEqual(scoutDemoState(99),scoutDemoState(3))
 assert.deepEqual(scoutDemoState(-1),scoutDemoState(0))
 assert.deepEqual(scoutDemoState(NaN),scoutDemoState(0))
})
