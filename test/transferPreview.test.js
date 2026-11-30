import test from 'node:test';
import assert from 'node:assert/strict';
import { transferPresentation, postTransferPresentations } from '../src/components/transferPreview.js';

const player = { playerId: 1, playerName: 'Player', photoUrl: 'https://media.api-sports.io/football/players/1.png' };
const from = { teamId: 2, teamName: 'Origin' };
const to = { teamId: 3, teamName: 'Destination' };

test('explicit distinct roles render direction and stage', () => {
  const p = transferPresentation({ player, fromTeam: from, toTeam: to, stage: 'NEGOTIATING', relatedTeams: [from, to] });
  assert.equal(p.directed, true);
  assert.equal(p.stageLabel, '협상 중');
});
test('legacy mapped posts never infer direction or a stage', () => {
  const p = transferPresentation({ player, relatedTeams: [from, to] });
  assert.equal(p.directed, false);
  assert.equal(p.stageLabel, '이적 관련');
  assert.equal(p.teams.length, 2);
});
test('same club and contract extension never render arrow', () => {
  assert.equal(transferPresentation({ player, fromTeam: from, toTeam: from }).directed, false);
  assert.equal(transferPresentation({ player, fromTeam: from, toTeam: to, stage: 'CONTRACT_EXTENSION' }).directed, false);
});
test('unknown stage and missing player use neutral label', () => {
  assert.equal(transferPresentation({ player, stage: 'UNKNOWN' }).stageLabel, '이적 관련');
  assert.equal(transferPresentation({ relatedTeams: [from], stage: 'OFFICIAL' }).stageLabel, '이적 관련');
});
test('no preview or empty data keeps regular card', () => {
  assert.equal(transferPresentation(null), null);
  assert.equal(transferPresentation({ relatedTeams: [], relatedPlayers: [] }), null);
});
test('ambiguous subjects show related players without fabricated direction', () => {
  const p = transferPresentation({ relatedPlayers: [player, { playerId: 4, playerName: 'Other' }], relatedTeams: [from, to] });
  assert.equal(p.player, null);
  assert.equal(p.players.length, 2);
  assert.equal(p.directed, false);
});

test('explicit single roles preserve their direction without guessing', () => {
  assert.equal(transferPresentation({ player, fromTeam: from }).routeKind, 'origin');
  assert.equal(transferPresentation({ player, toTeam: to }).routeKind, 'destination');
  assert.equal(transferPresentation({ player, relatedTeams: [from] }).routeKind, null);
  assert.equal(transferPresentation({ player, fromTeam: from, stage: 'CONTRACT_EXTENSION' }).routeKind, null);
});

test('unmapped names render a route without fake ids', () => {
  const p = transferPresentation({
    player: { playerId: null, playerName: 'Unknown Player', photoUrl: null },
    fromTeam: { teamId: null, teamName: 'Unknown Origin' },
    toTeam: { teamId: null, teamName: 'Unknown Destination' },
    stage: 'NEGOTIATING'
  });
  assert.equal(p.player.playerId, null);
  assert.equal(p.directed, true);
  assert.equal(p.stageLabel, '협상 중');
});
test('text-only identical clubs never render direction', () => {
  const team = { teamId: null, teamName: 'Same Club' };
  assert.equal(transferPresentation({ player, fromTeam: team, toTeam: team }).directed, false);
});

test('detail and list use the same multi-context priority', () => {
  const contexts = [{ player, fromTeam: from, toTeam: to }, { player, fromTeam: from }];
  assert.equal(postTransferPresentations({ transferContexts: contexts }, false).length, 2);
  assert.equal(postTransferPresentations({ newsType: 'MANAGER_CHANGE', transferContexts: contexts }, true).length, 0);
  assert.equal(postTransferPresentations({ transferPreview: contexts[0], transferContexts: [] }, true).length, 1);
  assert.equal(postTransferPresentations({ newsType: 'GENERAL_NEWS', transferPreview: contexts[0] }, true).length, 0);
});
