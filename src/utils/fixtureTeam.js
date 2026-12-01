const validName = value => typeof value === 'string' && value.trim() && value.trim() !== '—' ? value.trim() : null;
const validLogo = value => typeof value === 'string' && /^https:\/\/media\.api-sports\.io\/football\/teams\/\d+\.png$/.test(value) ? value : null;
const positiveId = value => /^[1-9]\d*$/.test(String(value ?? '')) ? String(value) : null;

export function fixtureTeamMeta(team, directory = []) {
  const id = positiveId(team?.teamId);
  const apiId = positiveId(team?.apiFootballId);
  const registered = (Array.isArray(directory) ? directory : []).find(item =>
    (id && positiveId(item?.teamId) === id) ||
    (!id && apiId && positiveId(item?.apiFootballId) === apiId)
  );
  const externalId = apiId || positiveId(registered?.apiFootballId);
  return {
    name: validName(registered?.teamNameKo) || validName(team?.teamNameKo) ||
      validName(team?.teamName) || validName(registered?.teamName) || '팀 정보 없음',
    logo: validLogo(team?.logoUrl) || validLogo(registered?.logoUrl) ||
      (externalId ? `https://media.api-sports.io/football/teams/${externalId}.png` : null)
  };
}
