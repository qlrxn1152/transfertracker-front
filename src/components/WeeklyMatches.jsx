import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFixtures } from '../api/client';
import { LEAGUES } from '../constants';
import { fixtureTeamMeta } from '../utils/fixtureTeam.js';

import { remainingWeekDates, collectUpcoming, selectWeeklyMatches } from '../utils/weeklyMatches.js';
const KST = 'Asia/Seoul';
const display = value => new Intl.DateTimeFormat('ko-KR',{timeZone:KST,month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',hour12:false}).format(new Date(value));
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
    const dates=remainingWeekDates(now);
    setState(s=>({...s,loading:true}));
    Promise.allSettled(dates.map(date=>getFixtures({date},controller.signal))).then(results=>{
      if(controller.signal.aborted)return;
      const good=results.filter(r=>r.status==='fulfilled'&&Array.isArray(r.value));
      const rows=collectUpcoming(good.flatMap(r=>r.value),now);
      setState({loading:false,fixtures:rows,partial:good.length<dates.length,error:!good.length});
    });
    return ()=>controller.abort();
  },[sample,refreshKey]);
  const selected=useMemo(()=>selectWeeklyMatches(state.fixtures,favorites),[state.fixtures,favorites]);
  if(sample)return null;
  return <section className="weekly-matches" aria-label="이번 주 기대 매치">
    <header><div><p className="eyebrow">MATCH OF THE WEEK</p><h2>이번 주 기대 매치</h2><p>일요일까지 남은 경기 · 한국 시간 · VEYRO 추천</p></div><Link to="/fixtures">전체 경기 →</Link></header>
    {state.loading?<p role="status">경기 일정을 불러오는 중입니다.</p>:state.error?<p role="alert">경기 일정을 불러오지 못했습니다.</p>:!selected.length?<p>등록된 이번 주 남은 경기가 없습니다.</p>:<div className="weekly-match-grid">{selected.map((f,i)=><Link className={'weekly-match '+(!i?'featured':'')} key={f.fixtureId} to={'/fixtures/'+f.fixtureId}><div className="weekly-match-meta"><span>{LEAGUES.find(([code])=>code===f.leagueCode)?.[1]||f.leagueCode||'기타 대회'}</span><span>{f.reason}</span></div><div className="weekly-match-teams"><Club team={f.homeTeam} teams={teams}/><span className="weekly-kickoff">VS</span><Club team={f.awayTeam} teams={teams}/></div><time dateTime={f.kickoffAt}>{display(f.kickoffAt)}</time><small>경기 상세 보기 →</small></Link>)}</div>}
    {state.partial&&!state.error&&<p role="status">일부 날짜의 경기 정보를 불러오지 못했습니다.</p>}
  </section>;
}
