import test from 'node:test';
import assert from 'node:assert/strict';
import { fixtureTeamMeta } from '../src/utils/fixtureTeam.js';

test('fixture team absent from directory keeps name and external crest', () => {
  assert.deepEqual(fixtureTeamMeta({ teamId: 2661, apiFootballId: 13976, teamName: '사바흐 FA' }, []), {
    name: '사바흐 FA', logo: 'https://media.api-sports.io/football/teams/13976.png'
  });
});
test('registered Korean name and validated logo take precedence', () => {
  assert.deepEqual(fixtureTeamMeta({ teamId: 47, apiFootballId: 533, teamName: 'Villarreal' }, [
    { teamId: '47', teamNameKo: '비야레알', logoUrl: 'https://media.api-sports.io/football/teams/533.png' }
  ]), { name: '비야레알', logo: 'https://media.api-sports.io/football/teams/533.png' });
});
test('placeholder directory name cannot hide fixture name', () => {
  assert.equal(fixtureTeamMeta({teamId: 1, teamName: 'Fixture club'}, [{teamId: 1, teamNameKo: '—'}]).name, 'Fixture club');
});
test('internal primary key is never used as external crest id', () => {
  assert.deepEqual(fixtureTeamMeta({teamId: 2661, teamName: 'Club'}, []), {name: 'Club', logo: null});
});
test('reject malformed URLs and invalid external IDs', () => {
  assert.deepEqual(fixtureTeamMeta({teamId: 1, apiFootballId: -1, logoUrl: 'https://example.com/logo.png'}, null), {name: '팀 정보 없음', logo: null});
});
test('missing IDs cannot accidentally match an incomplete directory entry', () => {
  assert.deepEqual(fixtureTeamMeta(null, [{teamName: 'Wrong club'}]), {name: '팀 정보 없음', logo: null});
});
