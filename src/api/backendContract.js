// Adapt backend wire DTOs to the existing UI model in one place.
export function normalizePost(post, fallbackSource = '') {
  if (!post || typeof post !== 'object') return post;
  const team = post.teams?.[0];
  const player = post.players?.[0];
  return {
    ...post,
    source: post.journalist || post.source || post.sourcer || post.sourcerName || fallbackSource,
    content: post.content ?? post.postContent ?? '',
    photoUrl: post.photoUrl ?? post.postPhotoUrl ?? null,
    postCreatedAt: post.externalPostCreatedAt ?? post.postCreatedAt ?? post.contentCreatedAt ?? post.createdAt ?? post.publishedAt ?? null,
    teamId: post.teamId ?? team?.teamId ?? null,
    teamName: post.teamName ?? team?.teamNameKo ?? team?.teamName ?? null,
    playerId: post.playerId ?? player?.playerId ?? null,
    playerName: post.playerName ?? player?.playerNameKo ?? player?.playerName ?? null
  };
}

export function normalizePostsResponse(response, fallbackSource = '') {
  if (!response || !Array.isArray(response.posts)) return response;
  return { ...response, posts: response.posts.map(post => normalizePost(post, fallbackSource)) };
}

export function normalizeTeamDetail(response) {
  if (!response) return response;
  const players = response.teamPlayers ?? response.players;
  const team = response.teamDetail ?? response.teams;
  return {
    ...response,
    teams: team ? { ...team, teamPlayerCount: players?.teamPlayerCount ?? team.teamPlayerCount } : team,
    players,
    posts: normalizePostsResponse(response.teamPosts ?? response.posts)
  };
}

export function buildPostPath(filters = {}, page = 0) {
  const params = new URLSearchParams({ page: String(page) });
  for (const key of ['journalist', 'transferRelated', 'keyword', 'teamId', 'playerId']) {
    const value = filters[key];
    if (value != null && value !== '') params.set(key, String(value));
  }
  return '/api/posts?' + params;
}

export async function collectTeams(getJson, filters = {}, signal, onPage) {
  const teams = new Map();
  for (let page = 0; ; page++) {
    const params = new URLSearchParams({ ...filters, page: String(page) });
    const response = await getJson('/api/teams?' + params, signal);
    if (!Array.isArray(response?.teams)) throw new Error('Unexpected team response');
    let added = 0;
    for (const team of response.teams) {
      if (!teams.has(team.teamId)) added++;
      teams.set(team.teamId, team);
    }
    onPage?.([...teams.values()]);
    if (!response.hasNext) return { teams: [...teams.values()], hasNext: false, hasPrevious: false };
    if (!added) throw new Error('Team pagination did not advance');
  }
}
