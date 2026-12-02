import { normalizeTransfersResponse } from './transferResponse.js';
import { normalizePlayer, normalizePlayersResponse } from './playerResponse.js';
import { authSession, HttpError, isLegacyPlatform } from './authSession';

const CURRENT_PRODUCTION_API_URL = 'https://transfertracker-api-production.up.railway.app';
const configuredApiBaseUrl = String(import.meta.env.VITE_API_BASE_URL || '').replace(/\/$/, '');
// 초기 Railway 서비스 주소가 로컬 환경 파일에 남아 있어도 현재 운영 API를 사용한다.
const API_BASE_URL = configuredApiBaseUrl.includes('transfertracker-back-v1-production.up.railway.app')
  ? CURRENT_PRODUCTION_API_URL
  : configuredApiBaseUrl;

function apiUrl(path, baseUrl = API_BASE_URL) {
  return `${baseUrl}${path}`;
}

async function readErrorMessage(response, fallback) {
  const text = await response.text().catch(() => '');
  if (!text) return fallback;

  try {
    const body = JSON.parse(text);
    return body.message || fallback;
  } catch {
    return text;
  }
}

async function request(path, options = {}) {
  const { token, baseUrl, headers, ...fetchOptions } = options;
  const authContext = token ? authSession.context(token) : null;
  if (token && !authContext) throw new HttpError(401, '로그인 상태가 변경되었습니다. 다시 시도해 주세요.');

  const send = bearer => fetch(apiUrl(path, baseUrl), {
    cache: 'no-store',
    ...fetchOptions,
    headers: {
      Accept: 'application/json',
      ...(fetchOptions.body ? { 'Content-Type': 'application/json' } : {}),
      ...(bearer ? { Authorization: `Bearer ${bearer}` } : {}),
      ...(headers || {})
    }
  });

  const sentToken = authContext?.accessToken ?? token;
  let response = await send(sentToken);

  // Retry exactly once, and only for an explicit authentication rejection.
  // Never replay on a network error, 403, or a different logged-in account.
  if (response.status === 401 && authContext && !fetchOptions.signal?.aborted) {
    const refreshed = await authSession.refreshAfterUnauthorized(authContext, sentToken);
    if (fetchOptions.signal?.aborted) throw new DOMException('Aborted', 'AbortError');
    if (refreshed) response = await send(refreshed.accessToken);
  }

  if (!response.ok) {
    throw new HttpError(response.status, await readErrorMessage(response, `요청 실패 (${response.status})`));
  }

  if (response.status === 204) return null;
  const text = await response.text();
  return text ? JSON.parse(text) : null;
}

export const getJson = (path, signal) => request(path, { signal });

export function getTransfers({ page, keyWord, leagueCode, teamId }, signal) {
  const params = new URLSearchParams({ page: String(page), keyWord: keyWord || '' });
  if (leagueCode) params.set('leagueCode', leagueCode);
  if (teamId) params.set('teamId', teamId);

  return getJson(`/api/transfers?${params}`, signal).then(normalizeTransfersResponse);
}

export const getTeamTransfers = (teamId, page = 0, signal) =>
  getJson(`/api/transfers/team/${encodeURIComponent(teamId)}?page=${page}`, signal).then(normalizeTransfersResponse);

export function getPlayers({ page, keyWord, leagueCode, teamId }, signal) {
  const params = new URLSearchParams({ page: String(page), keyWord: keyWord || '' });
  if (leagueCode) params.set('leagueCode', leagueCode);
  if (teamId) params.set('teamId', teamId);

  return getJson(`/api/players?${params}`, signal).then(normalizePlayersResponse);
}

export const getTeams = signal => getJson('/api/teams', signal);
export const getTeamsByLeague = (leagueCode, signal) =>
  getJson(`/api/teams/collection/league?leagueCode=${encodeURIComponent(leagueCode)}`, signal);

// Fixture API는 경기 결과를 프론트에서 추정하지 않고, 서버가 저장한 최신
// 상태·점수만 그대로 사용한다. date는 백엔드 조회 정책과 동일하게 KST 날짜다.
export const getFixtures = ({ date, leagueCode } = {}, signal) => {
  const params = new URLSearchParams();
  if (date) params.set('date', date);
  if (leagueCode) params.set('leagueCode', leagueCode);
  return getJson(`/api/fixtures?${params.toString()}`, signal);
};

// 상세 API는 경기 본문과 이벤트 타임라인을 함께 반환한다. 목록 응답과
// 혼용하지 않아야 점수·팀명·이벤트가 모두 정상적으로 표시된다.
export const getFixture = (fixtureId, signal) =>
  getJson(`/api/fixtures/${encodeURIComponent(fixtureId)}`, signal)
    .then(data => ({
      fixture: data?.fixture ?? data ?? null,
      events: Array.isArray(data?.events) ? data.events : [],
      lineups: Array.isArray(data?.lineups) ? data.lineups : []
    }));

export const getFixtureStatistics = (fixtureId, signal) =>
  getJson(`/api/fixtures/${encodeURIComponent(fixtureId)}/statistics`, signal);

export const getFixturePlayerStatistics = (fixtureId, signal) =>
  getJson(`/api/fixtures/${encodeURIComponent(fixtureId)}/player-statistics`, signal);

export const getTeamFixtures = (teamId, page = 0, signal) =>
  getJson(`/api/fixtures/teams/${encodeURIComponent(teamId)}?page=${page}`, signal);

export const getTeamUpcomingFixtures = (teamId, signal) =>
  getJson(`/api/fixtures/teams/${encodeURIComponent(teamId)}/upcoming`, signal);

export const getTeamRecentFixtures = (teamId, signal) =>
  getJson(`/api/fixtures/teams/${encodeURIComponent(teamId)}/recent`, signal);

export const getPlayer = (playerId, signal) => getJson(`/api/players/${playerId}`, signal)
  .then(normalizePlayer);
export const getPlayerTransfers = (playerId, signal) =>
  getJson(`/api/transfers/player/${encodeURIComponent(playerId)}`, signal);

export const getPlayerSeasonStatistics = (playerId, signal) =>
  getJson(`/api/players/${encodeURIComponent(playerId)}/season-statistics`, signal);

export const getPlayerRankings = ({ leagueCode, season, type }, signal) => {
  const params = new URLSearchParams({ leagueCode, type });
  if (season) params.set('season', String(season));
  return getJson(`/api/player-rankings?${params}`, signal);
};

export const getLeagueStandings = ({ leagueCode, season }, signal) => {
  const params = new URLSearchParams({ leagueCode });
  if (season) params.set('season', String(season));
  return getJson(`/api/standings?${params}`, signal);
};

function normalizePost(post, fallbackSource = '') {
  if (!post || typeof post !== 'object') return post;

  return {
    ...post,
    source: post.source ?? post.journalist ?? post.sourcer ?? fallbackSource,
    content: post.content ?? post.postContent ?? '',
    photoUrl: post.photoUrl ?? post.postPhotoUrl ?? null,
    postCreatedAt: post.postCreatedAt ?? post.contentCreatedAt ?? post.createdAt ?? post.publishedAt ?? null
  };
}

function normalizePostsResponse(response, fallbackSource = '') {
  if (!response || typeof response !== 'object') return response;

  return {
    ...response,
    posts: Array.isArray(response.posts)
      ? response.posts.map(post => normalizePost(post, fallbackSource))
      : response.posts
  };
}

function normalizeFavoriteTeamsResponse(response) {
  if (!response || typeof response !== 'object') return response;

  return {
    ...response,
    postDetails: Array.isArray(response.postDetails)
      ? response.postDetails.map(post => normalizePost(post))
      : response.postDetails
  };
}

function normalizeFollowedJournalistPostsResponse(response) {
  if (!response || typeof response !== 'object') return response;

  return {
    ...response,
    allJournalistsPosts: Array.isArray(response.allJournalistsPosts)
      ? response.allJournalistsPosts.map(page => normalizePostsResponse(page))
      : response.allJournalistsPosts
  };
}

export const getTeamDetail = (teamId, signal) => getJson(`/api/teams/${teamId}/detail`, signal)
  .then(response => ({ ...response, posts: normalizePostsResponse(response?.posts) }));

export const getPostSources = signal => getJson('/api/posts/sources', signal);

export const getPosts = (signal, page = 0) =>
  getJson(`/api/posts?page=${page}`, signal).then(normalizePostsResponse);

export const getTransferPosts = (signal, page = 0) =>
  getJson(`/api/posts/transfers?page=${page}`, signal).then(normalizePostsResponse);
export const getPostsBySource = (source, signal, page = 0) =>
  getJson(`/api/posts/journalists/${encodeURIComponent(source)}?page=${page}`, signal)
    .then(response => normalizePostsResponse(response, source));

export const getPostsByTeam = (teamId, signal, page = 0) =>
  getJson(`/api/posts/teams/${teamId}?page=${page}`, signal).then(normalizePostsResponse);

export const getPostsByPlayer = (playerId, signal, page = 0) =>
  getJson(`/api/posts/players/${playerId}?page=${page}`, signal).then(normalizePostsResponse);

export const getPost = (postId, signal) => getJson(`/api/posts/${postId}`, signal)
  .then(response => {
    if (response?.post) return { ...response, post: normalizePost(response.post) };
    return normalizePost(response);
  });

export const signUpMember = ({ loginId, password }) => request('/api/members/signup', {
  method: 'POST',
  body: JSON.stringify({ loginId, password })
});

export const loginMember = ({ loginId, password }) => isLegacyPlatform
  ? request('/api/members/login', { method: 'POST', body: JSON.stringify({ loginId, password }) })
  : authSession.login({ loginId, password });

// 카카오 인증은 서버가 client secret으로 인가 코드를 교환해야 하므로,
// 브라우저는 이 시작 URL로만 이동한다.
export const getKakaoLoginUrl = () => isLegacyPlatform
  ? apiUrl('/api/auth/kakao/authorize')
  : '/api/auth/kakao/authorize?web=true';

export const getMyMemberId = (token, signal) => request('/api/members/me', { token, signal });
export const getFavoriteTeams = (token, signal) =>
  request('/api/members/favorite-teams?page=0', { token, signal }).then(normalizeFavoriteTeamsResponse);
export const addFavoriteTeams = (token, teamIds) => request('/api/members/favorite-teams', {
  method: 'POST',
  token,
  body: JSON.stringify({ teamIds })
});
export const deleteFavoriteTeam = (token, teamId) => request(`/api/members/favorite-teams/${teamId}`, {
  method: 'DELETE',
  token
});

export const getFollowedPlayers = (token, signal) =>
  request('/api/members/me/players/following', { token, signal });

export const followPlayer = (token, playerId) => request('/api/members/me/players/follow', {
  method: 'POST',
  token,
  body: JSON.stringify({ playerId: Number(playerId) })
});

export const unfollowPlayer = (token, playerId) => request('/api/members/me/players/unfollow', {
  method: 'DELETE',
  token,
  body: JSON.stringify({ playerId: Number(playerId) })
});

export const getFollowedJournalists = (token, signal) =>
  request('/api/members/me/journalists/following', { token, signal });
export const followJournalist = (token, journalist) => request('/api/members/me/journalists/follow', {
  method: 'POST',
  token,
  body: JSON.stringify({ journalist })
});
export const unfollowJournalist = (token, journalist) => request('/api/members/me/journalists/follow', {
  method: 'DELETE',
  token,
  body: JSON.stringify({ journalist })
});
export const getFollowedJournalistPosts = (token, signal, page = 0) =>
  request(`/api/members/me/journalists/posts?page=${page}`, { token, signal })
    .then(normalizeFollowedJournalistPostsResponse);

// FCM 토큰은 로그인한 회원에게 귀속된다. 백엔드는 관심 팀에 새 게시물이
// 연결될 때 이 토큰으로 실제 알림을 보낸다.
export const registerFcmToken = (token, fcmToken) => request('/api/members/me/fcm-tokens', {
  method: 'POST',
  token,
  body: JSON.stringify({ platform: 'WEB', token: fcmToken })
});

// 운영자만 호출 가능한 실제 FCM 흐름 점검용 게시물 발행 API입니다.
export const publishNotificationTestPost = (token, teamId) => request(
  `/external/api/posts/notification-test/${encodeURIComponent(teamId)}`,
  { method: 'POST', token }
);

// 운영자가 DB에 이미 저장된 기자 게시물의 팔로워 푸시만 점검할 때 사용합니다.
export const publishJournalistNotificationTest = (token, postId) => request(
  `/external/api/posts/notification-test/journalist/${encodeURIComponent(postId)}`,
  { method: 'POST', token }
);

export const removeNotificationTestPosts = token => request('/external/api/posts/notification-test', {
  method: 'DELETE',
  token
});

// 개발 환경 관리자용: 선택한 기자의 최신 게시물을 동기화한다.
export const syncPosts = (token, source) => request(
  `/external/api/posts/${encodeURIComponent(source)}`,
  {
    method: 'POST',
    token
  }
);

export const getNotificationUnreadCount = (token, signal) => request('/api/members/me/notifications/unread-count', { token, signal });
export const getNotifications = (token, { cursor = null, unread = false } = {}, signal) => {
  const params = new URLSearchParams({ unread: String(unread) });
  if (cursor != null) params.set('cursor', String(cursor));
  return request('/api/members/me/notifications?' + params, { token, signal });
};
export const markNotificationRead = (token, id) => request('/api/members/me/notifications/' + encodeURIComponent(id) + '/read', { token, method: 'PATCH' });
export const markAllNotificationsRead = token => request('/api/members/me/notifications/read-all', { token, method: 'PATCH' });

export const deleteNotification = (token, id) => request('/api/members/me/notifications/' + encodeURIComponent(id), { token, method: 'DELETE' });
export const deleteAllNotifications = token => request('/api/members/me/notifications', { token, method: 'DELETE' });
