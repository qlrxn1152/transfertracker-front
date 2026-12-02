import test from 'node:test';
import assert from 'node:assert/strict';
import { normalizeTransferList, normalizePlayerTransferHistory, fetchPlayerTransferHistory } from '../src/api/transferResponse.js';

test('new transfer photo field is mapped without changing pagination or team ids', () => {
  const item = { transferId: 1, playerId: 2, playerPhotoUrl: 'new.png', inTeamId: 3, outTeamId: 4, inTeamPhotoUrl: 'team.png' };
  assert.deepEqual(normalizeTransferList({ transfers: [item], hasNext: true, hasPrevious: false }), {
    transfers: [{ ...item, photoUrl: 'new.png' }], hasNext: true, hasPrevious: false
  });
});
test('legacy transfer photo is retained', () => {
  assert.equal(normalizeTransferList({ transfers: [{ photoUrl: 'old.png' }] }).transfers[0].photoUrl, 'old.png');
});
test('new and legacy player history preserve records and order', () => {
  const items = [{ date: '2026-07-01', type: 'Loan' }, { date: '2024-07-01', type: 'Free' }];
  for (const key of ['transfers', 'playerTransfers']) {
    assert.deepEqual(normalizePlayerTransferHistory({ playerName: 'P', [key]: items }).playerTransfers,
      items.map(item => ({ ...item, photoUrl: null })));
  }
});
test('empty history stays empty and malformed history is not disguised', () => {
  assert.deepEqual(normalizePlayerTransferHistory({ transfers: [] }).playerTransfers, []);
  assert.deepEqual(normalizePlayerTransferHistory({ transfers: null }), { transfers: null });
});
test('new endpoint succeeds without fallback', async () => {
  const paths = [];
  const signal = new AbortController().signal;
  const response = { transfers: [] };
  assert.equal(await fetchPlayerTransferHistory(async (path, received) => {
    paths.push(path); assert.equal(received, signal); return response;
  }, 12, signal), response);
  assert.deepEqual(paths, ['/api/transfers/player/12']);
});
test('404 falls back to the legacy endpoint', async () => {
  const paths = [];
  const response = { playerTransfers: [] };
  assert.equal(await fetchPlayerTransferHistory(async path => {
    paths.push(path);
    if (paths.length === 1) throw Object.assign(new Error('missing'), { status: 404 });
    return response;
  }, 12), response);
  assert.deepEqual(paths, ['/api/transfers/player/12', '/api/players/12/transfers']);
});
for (const status of [400, 401, 403, 429, 500, 503, undefined]) {
  test('no fallback for error ' + status, async () => {
    const error = Object.assign(new Error('failed'), { status });
    let calls = 0;
    await assert.rejects(fetchPlayerTransferHistory(async () => { calls++; throw error; }, 12), e => e === error);
    assert.equal(calls, 1);
  });
}
test('aborted request is not retried', async () => {
  const controller = new AbortController();
  let calls = 0;
  await assert.rejects(fetchPlayerTransferHistory(async () => {
    calls++; controller.abort(); throw Object.assign(new Error('missing'), { status: 404 });
  }, 12, controller.signal));
  assert.equal(calls, 1);
});
