export function normalizePlayer(player) {
  if (!player || typeof player !== 'object' || Array.isArray(player)) return player;
  const nested = Object.hasOwn(player, 'team');
  const team = player.team;
  return {
    ...player,
    playerId: player.playerId ?? player.id ?? null,
    photoUrl: player.playerPhotoUrl ?? player.photoUrl ?? null,
    teamId: nested ? team?.teamId ?? null : player.teamId ?? null,
    teamName: nested ? team?.teamName ?? null : player.teamName ?? null,
    teamNameKo: nested ? team?.teamNameKo ?? null : player.teamNameKo ?? null,
    teamLogoUrl: nested ? team?.logoUrl ?? null : player.teamLogoUrl ?? null
  };
}

export function normalizePlayersResponse(response) {
  if (!response || !Array.isArray(response.players)) return response;
  return { ...response, players: response.players.map(normalizePlayer) };
}
