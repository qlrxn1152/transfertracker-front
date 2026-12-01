import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFixtures } from '../api/client';
import { LEAGUES } from '../constants';
import { fixtureTeamMeta } from '../utils/fixtureTeam.js';

const KST = 'Asia/Seoul';
const dateKey = date => new Intl.DateTimeFormat('en-CA', {timeZone:KST,year:'numeric',month:'2-digit',day:'2-digit'}).format(date);
const display = value => new Intl.DateTimeFormat('ko-KR',{timeZone:KST,month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
const upcoming = new Set(['NOT_STARTED','NS','SCHEDULED']);
const rivalry = [[33,40],[42,49],[50,33],[541,529],[157,165],[489,505],[85,81]];
const prominent = new Set([33,40,42,49,50,47,541,529,157,165,489,505,85,81,496,505]);
function rank(f, favorites) {
  const ids = [Number(f.homeTeam?.apiFootballId),Number(f.awayTeam?.apiFootballId)];
  const rival = rivalry.some(pair => pair.every(id => ids.includes(id)));
  const followed = [f.homeTeam,f.awayTeam].some(t => t?.teamId != null && favorites.has(String(t.teamId)));
  const big = ids.every(id => prominent.has(id));
  const european = f.leagueCode === 'CHAMPIONS_LEAGUE';
  const final = /^(final|결승)$/i.test(String(f.round || '').trim());
  const semi = /semi.final|준결승/i.test(String(f.round || ''));
  return {score:(rival?40:0)+(followed?15:0)+(big?20:0)+(european?25:0)+(final?40:semi?30:0), reason:rival?'라이벌 매치':final?'결승전':semi?'준결승':european?'챔피언스리그':followed?'관심 팀 경기':big?'주요 구단 대결':'예정 경기'};
}
function Club({team,teams}) {
  const {name,logo} = fixtureTeamMeta(team,teams);
  return <span className="weekly-club"><span className="weekly-crest">{name.slice(0,1)}{logo && <img src={logo} alt="" onError={e=>e.currentTarget.remove()} />}</span><strong>{name}</strong></span>;
}
export default function WeeklyMatches({sample,teams,favorites=[],refreshKey}) {
  const [state,setState] = useState({loading:true,fixtures:[],partial:false,error:false});
  useEffect(()=>{
    if(sample){setState({loading:false,fixtures:[],partial:false,error:false});return;}
    const controller=new AbortController();
    const now=new Date();
    const today=dateKey(now);
    const noon=new Date(today+'T12:00:00+09:00');
    const weekday=(noon.getUTCDay()+6)%7;
    const dates=Array.from({length:7-weekday},(_,i)=>dateKey(new Date(noon.getTime()+i*86400000)));
    setState(s=>({...s,loading:true}));
    Promise.allSettled(dates.map(date=>getFixtures({date},controller.signal))).then(results=>{
      if(controller.signal.aborted)return;
      const good=results.filter(r=>r.status==='fulfilled'&&Array.isArray(r.value));
      const rows=good.flatMap(r=>r.value).filter(f=>f.fixtureId!=null&&upcoming.has(f.status)&&Date.parse(f.kickoffAt)>now.getTime());
      setState({loading:false,fixtures:[...new Map(rows.map(f=>[String(f.fixtureId),f])).values()],partial:good.length<dates.length,error:!good.length});
    });
    return ()=>controller.abort();
  },[sample,refreshKey]);
  const selected=useMemo(()=>{
    const ids=new Set(favorites.map(t=>String(t.teamId)));
    return state.fixtures.map(f=>({...f,...rank(f,ids)})).sort((a,b)=>b.score-a.score||Date.parse(a.kickoffAt)-Date.parse(b.kickoffAt)).slice(0,4);
  },[state.fixtures,favorites]);
  if(sample)return null;
  return <section className="weekly-matches" aria-label="이번 주 기대 매치">
    <header><div><p className="eyebrow">MATCH OF THE WEEK</p><h2>이번 주 기대 매치</h2><p>일요일까지 남은 경기 · 한국 시간 · VEYRO 추천</p></div><Link to="/fixtures">전체 경기 →</Link></header>
    {state.loading?<p role="status">경기 일정을 불러오는 중입니다.</p>:state.error?<p role="alert">경기 일정을 불러오지 못했습니다.</p>:!selected.length?<p>등록된 이번 주 남은 경기가 없습니다.</p>:<div className="weekly-match-grid">{selected.map((f,i)=><Link className={'weekly-match '+(!i?'featured':'')} key={f.fixtureId} to={'/fixtures/'+f.fixtureId}><div className="weekly-match-meta"><span>{LEAGUES.find(([code])=>code===f.leagueCode)?.[1]||f.leagueCode||'기타 대회'}</span><span>{f.reason}</span></div><div className="weekly-match-teams"><Club team={f.homeTeam} teams={teams}/><span className="weekly-kickoff">VS</span><Club team={f.awayTeam} teams={teams}/></div><time dateTime={f.kickoffAt}>{display(f.kickoffAt)}</time><small>경기 상세 보기 →</small></Link>)}</div>}
    {state.partial&&!state.error&&<p role="status">일부 날짜의 경기 정보를 불러오지 못했습니다.</p>}
  </section>;
}
