const STAGES = Object.freeze({
  INTEREST: '관심 단계',
  NEGOTIATING: '협상 중',
  BID_SUBMITTED: '공식 제안',
  AGREEMENT: '합의 보도',
  HERE_WE_GO: 'HERE WE GO',
  OFFICIAL: '오피셜',
  CONTRACT_EXTENSION: '계약 연장'
});

export function transferPresentation(preview) {
  if (!preview || typeof preview !== 'object') return null;
  const players = Array.isArray(preview.relatedPlayers) ? preview.relatedPlayers.filter(p => p?.playerId && p?.playerName) : [];
  const teams = Array.isArray(preview.relatedTeams) ? preview.relatedTeams.filter(t => t?.teamId && t?.teamName) : [];
  const player = preview.player?.playerName ? preview.player : null;
  const from = preview.fromTeam?.teamName ? preview.fromTeam : null;
  const to = preview.toTeam?.teamName ? preview.toTeam : null;
  // An association alone never implies a transfer direction.
  const directed = Boolean(player && from && to && !(from.teamId != null && to.teamId != null && String(from.teamId) === String(to.teamId)) && from.teamName.trim().toLowerCase() !== to.teamName.trim().toLowerCase() && preview.stage !== 'CONTRACT_EXTENSION');
  const routeKind = directed ? 'both' : player && preview.stage !== 'CONTRACT_EXTENSION' && from && !to ? 'origin' : player && preview.stage !== 'CONTRACT_EXTENSION' && to && !from ? 'destination' : null;
  if (!player && !players.length && !teams.length && !from && !to) return null;
  return { player, players, teams, from, to, directed, routeKind,
    stageLabel: player && Object.hasOwn(STAGES, preview.stage) ? STAGES[preview.stage] : '이적 관련' };
}

export function postTransferPresentations(post, legacyFlag) {
  if (['GENERAL_NEWS', 'MANAGER_CHANGE'].includes(post?.newsType)) return [];
  const contexts = Array.isArray(post?.transferContexts) ? post.transferContexts.map(transferPresentation).filter(Boolean) : [];
  if (contexts.length) return contexts;
  const legacy = legacyFlag === true ? transferPresentation(post?.transferPreview) : null;
  return legacy ? [legacy] : [];
}
