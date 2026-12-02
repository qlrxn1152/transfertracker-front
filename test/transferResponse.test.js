import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTransfersResponse } from '../src/api/transferResponse.js';

test('latest transfer DTO preserves IDs, logos and pagination', () => {
  const item = { transferId: 1, playerId: 2, playerPhotoUrl: 'player.png', inTeamId: 3, outTeamId: 4, inTeamPhotoUrl: 'in.png', outTeamPhotoUrl: 'out.png' };
  assert.deepEqual(normalizeTransfersResponse({ transfers: [item], hasNext: true, hasPrevious: false }), { transfers: [{ ...item, photoUrl: 'player.png' }], hasNext: true, hasPrevious: false });
});

test('empty transfer page stays empty', () => {
  assert.deepEqual(normalizeTransfersResponse({ transfers: [], hasNext: false }), { transfers: [], hasNext: false });
});
