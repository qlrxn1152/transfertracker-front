import test from 'node:test';
import assert from 'node:assert/strict';
import { leagueForm, fixtureResult, recentFixtures } from '../src/utils/recentForm.js';
const fixture = { fixtureId: 1, kickoffAt: '2026-11-20T10:00:00Z', status: 'FINISHED', homeTeam: { teamId: 1 }, awayTeam: { teamId: 2 }, homeScore: 2, awayScore: 1 };
test('league form uses last five in source order', () => assert.deepEqual(leagueForm('LWWDLW'), ['W','W','D','L','W']));
test('missing form is not fabricated', () => { assert.deepEqual(leagueForm(null), []); assert.deepEqual(leagueForm('W?D'), ['W','D']); });
test('results respect home and away perspectives', () => { assert.equal(fixtureResult(fixture, '1'), 'W'); assert.equal(fixtureResult(fixture, 2), 'L'); });
test('draw and extra time', () => { assert.equal(fixtureResult({...fixture, awayScore:2},1),'D'); assert.equal(fixtureResult({...fixture,status:'AFTER_EXTRA_TIME'},1),'W'); });
test('unfinished, unknown team, missing score and unresolved shootout do not fabricate results', () => {
  for (const [item,id] of [[{...fixture,status:'LIVE'},1],[fixture,3],[{...fixture,homeScore:null},1],[{...fixture,status:'AFTER_PENALTY',awayScore:2},1]]) assert.equal(fixtureResult(item,id),null);
});
test('latest five finished fixtures sorted without mutating input', () => {
  const items = Array.from({length:7},(_,i)=>({...fixture,fixtureId:i+1,kickoffAt:`2026-11-${10+i}T10:00:00Z`}));
  items.push({...fixture,fixtureId:8,status:'NOT_STARTED',kickoffAt:'2026-12-01T10:00:00Z'});
  assert.deepEqual(recentFixtures(items).map(x=>x.fixtureId),[7,6,5,4,3]);
  assert.equal(items[0].fixtureId,1);
});
