const FINISHED = new Set(['FINISHED', 'AFTER_EXTRA_TIME', 'AFTER_PENALTY']);

export function leagueForm(form) {
  return typeof form === 'string' ? [...form.toUpperCase()].filter(value => ['W', 'D', 'L'].includes(value)).slice(-5) : [];
}

export function fixtureResult(fixture, teamId) {
  if (!FINISHED.has(fixture?.status) || teamId == null) return null;
  const home = String(fixture.homeTeam?.teamId) === String(teamId);
  const away = String(fixture.awayTeam?.teamId) === String(teamId);
  if (home === away || !Number.isInteger(fixture.homeScore) || !Number.isInteger(fixture.awayScore) || fixture.homeScore < 0 || fixture.awayScore < 0) return null;
  const difference = home ? fixture.homeScore - fixture.awayScore : fixture.awayScore - fixture.homeScore;
  // Penalty shootout winner is not supplied separately by the current API.
  if (difference === 0 && fixture.status === 'AFTER_PENALTY') return null;
  return difference > 0 ? 'W' : difference < 0 ? 'L' : 'D';
}

export function recentFixtures(fixtures) {
  return (Array.isArray(fixtures) ? fixtures : [])
    .filter(fixture => FINISHED.has(fixture?.status) && Number.isFinite(Date.parse(fixture.kickoffAt)))
    .sort((a, b) => Date.parse(b.kickoffAt) - Date.parse(a.kickoffAt) || Number(b.fixtureId) - Number(a.fixtureId))
    .slice(0, 5);
}
