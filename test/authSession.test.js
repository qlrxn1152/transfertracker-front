import test from 'node:test';
import assert from 'node:assert/strict';
import { createAuthSession } from '../src/api/authSession.js';

const session = (token, memberId = 1) => ({ accessToken: token, memberId, loginId: 'user-' + memberId, memberGrade: 'USER' });
const json = (value, status = 200) => new Response(JSON.stringify(value), {
  status, headers: { 'Content-Type': 'application/json' }
});
const empty = status => new Response(null, { status });
function memoryStorage() {
  const data = new Map();
  return { getItem: key => data.get(key) ?? null, setItem: (key, value) => data.set(key, value),
    removeItem: key => data.delete(key), data };
}

test('web login uses first-party cookie and never persists token', async () => {
  const storage = memoryStorage();
  storage.setItem('transfertracker.session', JSON.stringify(session('legacy')));
  const auth = createAuthSession({ storage, locks: null, fetcher: async (path, options) => {
    assert.equal(path, '/api/members/login');
    assert.equal(options.credentials, 'same-origin');
    assert.equal(options.headers['X-Veyro-Auth'], '1');
    assert.deepEqual(JSON.parse(options.body), { loginId: 'user', password: 'password' });
    return json(session('access'));
  } });
  await auth.login({ loginId: 'user', password: 'password' });
  assert.equal(auth.getSession().accessToken, 'access');
  assert.equal(storage.getItem('transfertracker.session'), null);
  assert.ok([...storage.data.values()].every(value => !value.includes('accessToken')));
});

test('concurrent refresh calls share one network request', async () => {
  let calls = 0;
  const auth = createAuthSession({ storage: memoryStorage(), locks: null, fetcher: async path => {
    assert.equal(path, '/api/auth/refresh');
    calls++;
    await Promise.resolve();
    return json(session('fresh'));
  } });
  const [a, b, c] = await Promise.all([auth.restoreSession(), auth.restoreSession(), auth.restoreSession()]);
  assert.equal(calls, 1);
  assert.equal(a, b);
  assert.equal(b, c);
});

test('concurrent explicit 401s refresh once and reuse the new access token', async () => {
  let calls = 0;
  const auth = createAuthSession({ storage: memoryStorage(), locks: null, fetcher: async path => {
    assert.equal(path, '/api/auth/refresh');
    calls++;
    return json(session('new'));
  } });
  auth.acceptSession(session('old'));
  const ctx = auth.context('old');
  const [a, b] = await Promise.all([
    auth.refreshAfterUnauthorized(ctx, 'old'), auth.refreshAfterUnauthorized(ctx, 'old')
  ]);
  assert.equal(a.accessToken, 'new');
  assert.equal(b.accessToken, 'new');
  assert.equal((await auth.refreshAfterUnauthorized(ctx, 'old')).accessToken, 'new');
  assert.equal(calls, 1);
});

test('refresh cannot retry a previous account request with a different account token', async () => {
  const auth = createAuthSession({ storage: memoryStorage(), locks: null,
    fetcher: async () => json(session('other', 2)) });
  auth.acceptSession(session('old'));
  const ctx = auth.context('old');
  assert.equal(await auth.refreshAfterUnauthorized(ctx, 'old'), null);
  assert.equal(auth.getSession().memberId, 2);
});

test('401 clears session but transport failures do not', async () => {
  let status = 503;
  const auth = createAuthSession({ storage: memoryStorage(), locks: null,
    fetcher: async () => empty(status) });
  auth.acceptSession(session('old'));
  await assert.rejects(auth.restoreSession(), { status: 503 });
  assert.equal(auth.getSession().accessToken, 'old');
  status = 401;
  assert.equal(await auth.restoreSession(), null);
  assert.equal(auth.getSession(), null);
});

test('logout requires successful server revocation before clearing UI', async () => {
  let status = 503;
  const auth = createAuthSession({ storage: memoryStorage(), locks: null,
    fetcher: async path => { assert.equal(path, '/api/auth/logout'); return empty(status); } });
  auth.acceptSession(session('old'));
  const ctx = auth.context('old');
  await assert.rejects(auth.logout(), { status: 503 });
  assert.equal(auth.getSession().accessToken, 'old');
  status = 204;
  await auth.logout();
  assert.equal(auth.getSession(), null);
  assert.equal(await auth.refreshAfterUnauthorized(ctx, 'old'), null);
});

test('cross-tab account change invalidates old request context immediately', async () => {
  const storage = memoryStorage();
  const auth = createAuthSession({ storage, locks: null, fetcher: async () => { throw Error('must not fetch'); } });
  auth.acceptSession(session('old'));
  const ctx = auth.context('old');
  storage.setItem('transfertracker.auth-change', JSON.stringify({ kind: 'login', id: 'other-tab' }));
  assert.equal(auth.context('old'), null);
  assert.equal(await auth.refreshAfterUnauthorized(ctx, 'old'), null);
});

test('legacy Kakao callback clears unrelated browser refresh cookie before using bearer', async () => {
  const auth = createAuthSession({ storage: memoryStorage(), locks: null,
    fetcher: async path => { assert.equal(path, '/api/auth/logout'); return empty(204); } });
  await auth.acceptLegacyOAuth(session('legacy'));
  assert.equal(auth.getSession().accessToken, 'legacy');
});
