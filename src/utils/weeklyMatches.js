const KST = 'Asia/Seoul';
export function dateKey(date) {
  const parts = new Intl.DateTimeFormat('en-CA', {timeZone:KST,year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
  const get = type => parts.find(p=>p.type===type).value;
  return get('year')+'-'+get('month')+'-'+get('day');
}
export function remainingWeekDates(now = new Date()) {
  const noon = new Date(dateKey(now)+'T12:00:00+09:00');
  const weekday = (noon.getUTCDay()+6)%7;
  return Array.from({length:7-weekday},(_,i)=>dateKey(new Date(noon.getTime()+i*86400000)));
}
const upcoming = new Set(['NOT_STARTED','NS','SCHEDULED']);
const rivalry = [[33,40],[42,49],[50,33],[541,529],[157,165],[489,496],[85,81]];
const prominent = new Set([33,40,42,49,50,47,541,529,157,165,489,505,85,81,496,505]);
export function rank(f, favorites) {
  const ids = [Number(f.homeTeam?.apiFootballId),Number(f.awayTeam?.apiFootballId)];
  const rival = rivalry.some(pair => pair.every(id => ids.includes(id)));
  const followed = [f.homeTeam,f.awayTeam].some(t => t?.teamId != null && favorites.has(String(t.teamId)));
  const big = ids.every(id => prominent.has(id));
  const european = f.leagueCode === 'CHAMPIONS_LEAGUE';
  const final = /^(final|결승)$/i.test(String(f.round || '').trim());
  const semi = /semi.final|준결승/i.test(String(f.round || ''));
  return {score:(rival?40:0)+(followed?15:0)+(big?20:0)+(european?25:0)+(final?40:semi?30:0), reason:rival?'라이벌 매치':final?'결승전':semi?'준결승':european?'챔피언스리그':followed?'관심 팀 경기':big?'주요 구단 대결':'예정 경기'};
}

export function collectUpcoming(rows, now = new Date()) {
  return [...new Map(rows.filter(f=>f?.fixtureId!=null&&upcoming.has(f.status)&&Date.parse(f.kickoffAt)>now.getTime()).map(f=>[String(f.fixtureId),f])).values()];
}
export function selectWeeklyMatches(fixtures, favorites = []) {
  const ids = new Set(favorites.filter(t=>t?.teamId!=null).map(t=>String(t.teamId)));
  return fixtures.map(f=>({...f,...rank(f,ids)})).sort((a,b)=>b.score-a.score||Date.parse(a.kickoffAt)-Date.parse(b.kickoffAt)||String(a.fixtureId).localeCompare(String(b.fixtureId))).slice(0,4);
}
