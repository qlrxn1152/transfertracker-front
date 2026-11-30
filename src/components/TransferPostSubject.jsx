import { useState } from 'react';
import { Link } from 'react-router-dom';
import { logoUrl, photoUrl } from '../utils';
import './TransferPostSubject.css';

function EntityImage({ url, name, className }) {
  const [failed, setFailed] = useState(false);
  return <span className={className} aria-hidden="true">
    {url && !failed
      ? <img src={url} alt="" loading="lazy" referrerPolicy="no-referrer" onError={() => setFailed(true)} />
      : <span>{String(name || '?').slice(0, 1)}</span>}
  </span>;
}

function TeamBadge({ team }) {
  if (team.teamId == null) return <span className="transfer-subject-team"><EntityImage name={team.teamName} className="transfer-subject-logo" /><span>{team.teamName}</span></span>;
  return <Link className="transfer-subject-team" to={'/teams/' + team.teamId}>
    <EntityImage key={team.logoUrl} url={logoUrl(team.logoUrl)} name={team.teamName} className="transfer-subject-logo" />
    <span>{team.teamName}</span>
  </Link>;
}

function PlayerName({ player, onPlayerOpen }) {
  if (player.playerId == null) return <strong className="transfer-subject-name">{player.playerName}</strong>;
  return onPlayerOpen
    ? <button type="button" className="transfer-subject-name" onClick={() => onPlayerOpen(Number(player.playerId))}>{player.playerName}</button>
    : <Link className="transfer-subject-name" to={'/players?player=' + encodeURIComponent(player.playerId)}>{player.playerName}</Link>;
}

export default function TransferPostSubject({ presentation, onPlayerOpen, bookmarked, onBookmark }) {
  const { player, players, teams, from, to, routeKind } = presentation;
  return <div className="transfer-subject">
    {player && <EntityImage key={player.photoUrl} url={player.photoUrl ? photoUrl(player.photoUrl) : null} name={player.playerName} className="transfer-subject-portrait" />}
    <div className="transfer-subject-main">
      {player ? <PlayerName player={player} onPlayerOpen={onPlayerOpen} /> : <strong className="transfer-subject-name">관련 선수·팀</strong>}
      {!player && players.length > 0 && <div className="transfer-subject-players">
        {players.map(p => <PlayerName key={p.playerId} player={p} onPlayerOpen={onPlayerOpen} />)}
      </div>}
      {routeKind ? <div className="transfer-subject-route" aria-label="보도된 이적 방향">
        {from ? <TeamBadge team={from} /> : <small>출발 팀 미확인</small>}
        <span className="transfer-subject-arrow" aria-hidden="true">→</span>
        {to ? <TeamBadge team={to} /> : <small>목적지 미확인</small>}
      </div> : teams.length > 0 && <div className="transfer-subject-related">
        <small>관련 팀</small>
        <div>{teams.map(t => <TeamBadge key={t.teamId} team={t} />)}</div>
      </div>}
    </div>
    {onBookmark && <button type="button" className="transfer-subject-bookmark" aria-pressed={bookmarked} aria-label={bookmarked ? '저장 해제' : '나중에 보기 저장'} onClick={onBookmark}>
      <svg viewBox="0 0 24 24" width="22" height="22" fill={bookmarked ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M6 5a2 2 0 0 1 2-2h8a2 2 0 0 1 2 2v16l-6-4-6 4z" /></svg>
    </button>}
  </div>;
}
