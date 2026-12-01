import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizePlayer, normalizePlayersResponse } from '../src/api/playerResponse.js';
const photo = 'https://media.api-sports.io/football/players/1485.png';
const crest = 'https://media.api-sports.io/football/teams/33.png';

test('legacy flat player response is preserved', () => {
  const p = normalizePlayer({playerId:212,playerName:'브루노 페르난데스',photoUrl:photo,teamName:'맨체스터 유나이티드'});
  assert.equal(p.photoUrl,photo); assert.equal(p.teamName,'맨체스터 유나이티드'); assert.equal(p.playerId,212);
});
test('new nested player response exposes same UI fields and crest', () => {
  const p = normalizePlayer({playerId:212,playerPhotoUrl:photo,team:{teamId:1,teamName:'맨체스터 유나이티드',logoUrl:crest}});
  assert.equal(p.photoUrl,photo); assert.equal(p.teamName,'맨체스터 유나이티드'); assert.equal(p.teamId,1); assert.equal(p.teamLogoUrl,crest);
});
test('list normalization preserves pagination', () => {
  const result = normalizePlayersResponse({hasNext:true,hasPrevious:false,players:[{id:212,playerPhotoUrl:photo,team:null}]});
  assert.equal(result.hasNext,true); assert.equal(result.hasPrevious,false); assert.equal(result.players[0].playerId,212); assert.equal(result.players[0].photoUrl,photo); assert.equal(result.players[0].teamName,null);
});
test('explicit missing club does not inherit stale legacy membership', () => {
  const p = normalizePlayer({playerId:212,team:null,teamId:1,teamName:'old',teamLogoUrl:crest});
  assert.equal(p.teamId,null); assert.equal(p.teamName,null); assert.equal(p.teamLogoUrl,null);
});
test('nested response takes precedence when both formats supplied', () => {
  const p = normalizePlayer({playerId:212,playerPhotoUrl:photo,photoUrl:'old',teamName:'old',team:{teamId:1,teamName:'new',logoUrl:crest}});
  assert.equal(p.photoUrl,photo); assert.equal(p.teamName,'new'); assert.equal(p.teamLogoUrl,crest);
});
test('invalid or empty response remains unchanged', () => {
  assert.equal(normalizePlayer(null),null); assert.equal(normalizePlayersResponse(null),null);
  assert.deepEqual(normalizePlayersResponse({players:[]}),{players:[]});
});
