const LEGACY_SESSION_KEY = 'transfertracker.session';
const AUTH_CHANGE_KEY = 'transfertracker.auth-change';
const LOCK_NAME = 'veyro-auth-session';
const TIMEOUT_MS = 12000;

// Apps in Toss uses the pre-existing cross-origin bearer flow until its WebView
// can use a first-party auth origin. Ordinary web never stores tokens in Web Storage.
export const isLegacyPlatform = import.meta.env?.VITE_APP_PLATFORM === 'toss';

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.name = 'HttpError';
    this.status = status;
  }
}

function browserStorage() {
  try { return globalThis.localStorage; } catch { return undefined; }
}

function validSession(value) {
  if (!value || typeof value.accessToken !== 'string' || !value.accessToken ||
      !Number.isSafeInteger(Number(value.memberId)) || Number(value.memberId) < 1 ||
      typeof value.loginId !== 'string') {
    throw new Error('서버 로그인 응답이 올바르지 않습니다.');
  }
  return { accessToken: value.accessToken, memberId: Number(value.memberId),
    loginId: value.loginId, memberGrade: value.memberGrade || 'USER' };
}

function jwtClaims(token) {
  try {
    const value = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    return JSON.parse(globalThis.atob(value));
  } catch { return null; }
}

export function createAuthSession({
  legacy = false,
  fetcher = (...args) => globalThis.fetch(...args),
  storage = browserStorage(),
  eventTarget = globalThis.window,
  locks = globalThis.navigator?.locks
} = {}) {
  let session = null;
  let revision = 0;
  let sessionMarker = null;
  let refreshTask = null;
  let localQueue = Promise.resolve();
  const listeners = new Set();

  function read(key) {
    try { return storage?.getItem(key) ?? null; } catch { return null; }
  }
  function write(key, value) {
    try { storage?.setItem(key, value); } catch { /* blocked storage */ }
  }
  function remove(key) {
    try { storage?.removeItem(key); } catch { /* blocked storage */ }
  }
  const marker = () => read(AUTH_CHANGE_KEY);

  if (legacy) {
    try {
      const saved = JSON.parse(read(LEGACY_SESSION_KEY) || 'null');
      const exp = jwtClaims(saved?.accessToken || '')?.exp;
      if (saved && Number.isFinite(exp) && exp * 1000 > Date.now()) session = validSession(saved);
      else remove(LEGACY_SESSION_KEY);
    } catch { remove(LEGACY_SESSION_KEY); }
  } else {
    // One-time migration from the previous bearer-only web implementation.
    remove(LEGACY_SESSION_KEY);
  }
  sessionMarker = marker();

  function publish(next, currentMarker = marker()) {
    sessionMarker = currentMarker;
    if (session === next) return;
    session = next;
    listeners.forEach(listener => listener());
  }

  function replace(next, kind) {
    revision++;
    if (legacy) {
      if (next) write(LEGACY_SESSION_KEY, JSON.stringify(next));
      else remove(LEGACY_SESSION_KEY);
    } else if (kind) {
      // Cross-tab notification contains no credentials.
      write(AUTH_CHANGE_KEY, JSON.stringify({
        kind, id: globalThis.crypto?.randomUUID?.() || Date.now() + ':' + Math.random()
      }));
    }
    publish(next);
  }

  function withLock(task) {
    if (locks?.request) return locks.request(LOCK_NAME, { mode: 'exclusive' }, task);
    // Fallback serializes within this tab. Replay protection remains authoritative on the server.
    const result = localQueue.then(task, task);
    localQueue = result.catch(() => {});
    return result;
  }

  async function post(path, payload) {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const response = await fetcher(path, {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
        headers: { 'Accept': 'application/json', 'X-Veyro-Auth': '1',
          ...(payload ? { 'Content-Type': 'application/json' } : {}) },
        ...(payload ? { body: JSON.stringify(payload) } : {}),
        signal: controller.signal
      });
      if (!response.ok) {
        const body = await response.json().catch(() => null);
        throw new HttpError(response.status, body?.message ||
          (response.status === 401 ? '로그인 세션이 만료되었습니다.' : '인증 요청 실패 (' + response.status + ')'));
      }
      if (response.status === 204) return null;
      return validSession(await response.json());
    } finally { clearTimeout(timeout); }
  }

  function restoreSession() {
    if (legacy) return Promise.resolve(session);
    const requestedRevision = revision;
    const requestedMarker = marker();
    if (refreshTask?.revision === requestedRevision && refreshTask.marker === requestedMarker) {
      return refreshTask.promise;
    }
    const stillCurrent = () => revision === requestedRevision && marker() === requestedMarker;
    const promise = withLock(async () => {
      if (!stillCurrent()) return null;
      try {
        const next = await post('/api/auth/refresh');
        if (!stillCurrent()) return null;
        if (session && session.memberId !== next.memberId) revision++;
        publish(next, requestedMarker);
        return next;
      } catch (error) {
        if (error.status === 401) {
          if (stillCurrent()) publish(null, requestedMarker);
          return null;
        }
        // Network and configuration failures must not be treated as logout.
        throw error;
      }
    });
    const task = { revision: requestedRevision, marker: requestedMarker, promise };
    refreshTask = task;
    promise.then(() => { if (refreshTask === task) refreshTask = null; },
      () => { if (refreshTask === task) refreshTask = null; });
    return promise;
  }

  async function login(credentials) {
    return withLock(async () => {
      const next = await post('/api/members/login', credentials);
      replace(next, 'login');
      return next;
    });
  }

  async function logout() {
    return withLock(async () => {
      if (!legacy) await post('/api/auth/logout');
      replace(null, 'logout');
    });
  }

  function acceptSession(value) {
    if (value === session) return;
    replace(value ? validSession(value) : null, value ? 'login' : 'logout');
  }

  async function completeOAuthLogin() {
    return withLock(async () => {
      // The callback already installed the new cookie. Rotate and announce
      // the new identity while holding the same browser-wide auth lock.
      const next = await post('/api/auth/refresh');
      replace(next, 'login');
      return next;
    });
  }

  async function acceptLegacyOAuth(value) {
    const next = validSession(value);
    return withLock(async () => {
      // A legacy redirect supplies only an access token. Do not accidentally
      // restore an unrelated old web refresh cookie on this browser.
      if (!legacy) await post('/api/auth/logout');
      replace(next, legacy ? 'login' : 'logout');
      return next;
    });
  }

  function context(token) {
    if (!session || !token || sessionMarker !== marker()) return null;
    if (session.accessToken !== token && String(jwtClaims(token)?.sub) !== String(session.memberId)) return null;
    return { revision, marker: sessionMarker, memberId: session.memberId, accessToken: session.accessToken };
  }

  function isCurrent(ctx) {
    return !!session && revision === ctx.revision && marker() === ctx.marker
      && session.memberId === ctx.memberId;
  }

  async function refreshAfterUnauthorized(ctx, sentToken) {
    if (!ctx || !isCurrent(ctx)) return null;
    if (legacy) {
      replace(null, 'logout');
      return null;
    }
    if (session.accessToken !== sentToken) return session;
    const next = await restoreSession();
    return next && isCurrent(ctx) && next.memberId === ctx.memberId ? next : null;
  }

  function startCrossTabSync() {
    if (legacy || !eventTarget?.addEventListener) return () => {};
    const onStorage = event => {
      if (event.key !== AUTH_CHANGE_KEY || event.newValue !== marker() ||
          event.newValue === sessionMarker) return;
      revision++;
      publish(null);
      try {
        if (JSON.parse(event.newValue || 'null')?.kind === 'login') {
          restoreSession().catch(() => {});
        }
      } catch { /* invalid notification */ }
    };
    eventTarget.addEventListener('storage', onStorage);
    return () => eventTarget.removeEventListener('storage', onStorage);
  }

  return {
    getSession: () => session,
    subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
    restoreSession, login, logout, acceptSession, completeOAuthLogin, acceptLegacyOAuth,
    context, refreshAfterUnauthorized, startCrossTabSync
  };
}

export const authSession = createAuthSession({ legacy: isLegacyPlatform });
