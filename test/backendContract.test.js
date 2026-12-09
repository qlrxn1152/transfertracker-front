import test from 'node:test';
import assert from 'node:assert/strict';
import { buildPostPath, normalizePost, normalizePostsResponse, normalizeTeamDetail, collectTeams } from '../src/api/backendContract.js';

test('post filters use the unified endpoint and retain false', () => {
  const url = new URL(buildPostPath({ journalist: 'FABRIZIO_ROMANO', transferRelated: false, teamId: 3, playerId: 9, keyword: '한글' }, 2), 'https://example.com');
  assert.equal(url.pathname, '/api/posts');
  assert.deepEqual(Object.fromEntries(url.searchParams), { page: '2', journalist: 'FABRIZIO_ROMANO', transferRelated: 'false', keyword: '한글', teamId: '3', playerId: '9' });
});
test('post DTO retains all associations and maps legacy UI fields', () => {
  const post = { postId: 1, journalist: 'DAVID_ORNSTEIN', externalPostCreatedAt: '2026-12-01T00:00:00Z', transferRelated: false, teams: [{teamId: 2, teamName: 'Arsenal', teamNameKo: '아스널'}, {teamId: 3}], players: [{playerId: 4, playerName: 'Player'}] };
  const result = normalizePostsResponse({ posts: [post], hasNext: true, hasPrevious: false });
  assert.equal(result.posts[0].source, post.journalist);
  assert.equal(result.posts[0].postCreatedAt, post.externalPostCreatedAt);
  assert.equal(result.posts[0].teamName, '아스널');
  assert.equal(result.posts[0].playerId, 4);
  assert.equal(result.posts[0].teams.length, 2);
  assert.equal(result.posts[0].transferRelated, false);
  assert.equal(result.hasNext, true);
  assert.equal(normalizePost({teams: [], players: []}).teamId, null);
});
test('team detail adapts record field names and roster count', () => {
  const result = normalizeTeamDetail({teamDetail: {teamId: 1}, teamPlayers: {teamPlayers: [], teamPlayerCount: 0}, teamPosts: {posts: [], hasNext: false}});
  assert.equal(result.teams.teamId, 1);
  assert.equal(result.teams.teamPlayerCount, 0);
  assert.deepEqual(result.players.teamPlayers, []);
  assert.deepEqual(result.posts.posts, []);
});
test('team slices are collected until hasNext is false', async () => {
  const calls = [];
  const result = await collectTeams(async path => {
    calls.push(path);
    return {teams: [{teamId: calls.length}], hasNext: calls.length === 1};
  }, {leagueCode: 'EPL'});
  assert.deepEqual(calls, ['/api/teams?leagueCode=EPL&page=0', '/api/teams?leagueCode=EPL&page=1']);
  assert.deepEqual(result.teams.map(t => t.teamId), [1, 2]);
});
test('repeated team slices fail instead of looping', async () => {
  await assert.rejects(collectTeams(async () => ({teams: [{teamId: 1}], hasNext: true})), /did not advance/);
});

test('legacy journalist field and blank source are handled', () => {
  assert.equal(normalizePost({source: '', sourcerName: 'DAVID_ORNSTEIN'}).source, 'DAVID_ORNSTEIN');
});
test('team pages publish partial results before all pages complete', async () => {
  const seen = [];
  let page = 0;
  await collectTeams(async () => ({teams: [{teamId: ++page}], hasNext: page < 2}), {}, undefined, teams => seen.push(teams.map(t => t.teamId)));
  assert.deepEqual(seen, [[1], [1, 2]]);
});
