import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { getPlayers } from '../api/client';
import { demo } from '../demo';
import { logoUrl, photoUrl, teamDisplayName, text } from '../utils';
import { clearSearchHistory, readSearchHistory, rememberSearch } from '../utils/clientStore';
import './GlobalSearch.css';

const INITIALS = 'ㄱㄲㄴㄷㄸㄹㅁㅂㅃㅅㅆㅇㅈㅉㅊㅋㅌㅍㅎ';

function koreanInitials(value) {
  return String(value || '').split('').map(character => {
    const code = character.charCodeAt(0) - 0xac00;
    return code >= 0 && code < 11172 ? INITIALS[Math.floor(code / 588)] : character;
  }).join('');
}

function matchesQuery(value, query) {
  const candidate = text(value);
  return candidate.includes(query) || koreanInitials(value).includes(query);
}

export default function GlobalSearch({ sample, teams, onPlayerOpen }) {
  const navigate = useNavigate();
  const rootRef = useRef(null);
  const inputRef = useRef(null);
  const [query, setQuery] = useState('');
  const [players, setPlayers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [open, setOpen] = useState(false);
  const [history, setHistory] = useState(() => readSearchHistory());

  const quickTeams = useMemo(() => teams.slice(0, 5), [teams]);

  const teamResults = useMemo(() => {
    const q = text(query.trim());
    if (!q) return [];
    return teams
      .filter(team => matchesQuery(team.teamName, q) || matchesQuery(team.teamNameKo, q))
      .slice(0, 5);
  }, [query, teams]);

  useEffect(() => {
    const q = query.trim();
    if (!q) {
      setPlayers([]);
      setLoading(false);
      return;
    }

    const controller = new AbortController();
    const timer = setTimeout(async () => {
      setLoading(true);
      try {
        if (sample) {
          setPlayers(
            demo.players
              .filter(player => text(player.playerName).includes(text(q)))
              .slice(0, 5)
          );
        } else {
          const result = await getPlayers(
            { page: 0, keyWord: q, leagueCode: '', teamId: '' },
            controller.signal
          );
          setPlayers(Array.isArray(result.players) ? result.players.slice(0, 5) : []);
        }
      } catch (error) {
        if (error.name !== 'AbortError') setPlayers([]);
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }, 250);

    return () => {
      clearTimeout(timer);
      controller.abort();
    };
  }, [query, sample]);

  useEffect(() => {
    const close = event => {
      if (rootRef.current && !rootRef.current.contains(event.target)) setOpen(false);
    };
    document.addEventListener('pointerdown', close);
    return () => document.removeEventListener('pointerdown', close);
  }, []);

  useEffect(() => {
    const refresh = () => setHistory(readSearchHistory());
    window.addEventListener('veyro-client-store', refresh);
    return () => window.removeEventListener('veyro-client-store', refresh);
  }, []);

  useEffect(() => {
    const handleShortcut = event => {
      const target = event.target;
      const typing = target instanceof HTMLInputElement || target instanceof HTMLTextAreaElement || target?.isContentEditable;

      if (event.key === '/' && !typing && !event.metaKey && !event.ctrlKey && !event.altKey) {
        event.preventDefault();
        setOpen(true);
        inputRef.current?.focus();
      }

      if (event.key === 'Escape') {
        setOpen(false);
        inputRef.current?.blur();
      }
    };

    window.addEventListener('keydown', handleShortcut);
    return () => window.removeEventListener('keydown', handleShortcut);
  }, []);

  function selectTeam(teamId) {
    const team = teams.find(value => String(value.teamId) === String(teamId));
    if (team) {
      rememberSearch({ key: `team:${team.teamId}`, type: 'team', title: teamDisplayName(team), path: `/teams/${team.teamId}` });
      setHistory(readSearchHistory());
    }
    setOpen(false);
    setQuery('');
    navigate(`/teams/${teamId}`);
  }

  function selectPlayer(playerId) {
    const player = players.find(value => String(value.playerId) === String(playerId));
    if (player) {
      rememberSearch({ key: `player:${player.playerId}`, type: 'player', title: player.playerName, path: `/players?player=${player.playerId}` });
      setHistory(readSearchHistory());
    }
    setOpen(false);
    setQuery('');
    onPlayerOpen(Number(playerId));
  }

  return (
    <div className="global-search" ref={rootRef}>
      <label className="global-search-box">
        <span aria-hidden="true">⌕</span>
        <input
          ref={inputRef}
          type="search"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={event => {
            setQuery(event.target.value);
            setOpen(true);
          }}
          placeholder="선수 또는 팀 검색"
          aria-label="선수 또는 팀 전체 검색"
          onKeyDown={event => {
            if (event.key === 'Escape') {
              setOpen(false);
              event.currentTarget.blur();
            }
          }}
        />
        {!query && <kbd aria-label="검색 단축키">/</kbd>}
        {loading && <i aria-hidden="true" />}
      </label>

      {open && (
        <div className="global-search-panel">
          {!query.trim() && (
            <section className="global-search-start">
              <div className="global-search-history-head"><h3>최근 검색</h3>{history.length ? <button type="button" onClick={() => clearSearchHistory()}>비우기</button> : null}</div>
              {history.length ? history.slice(0, 4).map(item => (
                <button type="button" key={item.key} onClick={() => {
                  setOpen(false);
                  navigate(item.path);
                }}><span className="global-search-icon">{item.type === 'team' ? 'T' : 'P'}</span><span><strong>{item.title}</strong><small>{item.type === 'team' ? '팀 상세 보기' : '선수 상세 보기'}</small></span><em>→</em></button>
              )) : <p>아직 검색 기록이 없습니다.</p>}
              <h3>빠른 팀 이동</h3>
              {quickTeams.map(team => <button type="button" key={team.teamId} onClick={() => selectTeam(team.teamId)}><span className="global-search-icon">{teamDisplayName(team).slice(0, 1)}{logoUrl(team.logoUrl) && <img src={logoUrl(team.logoUrl)} alt="" onError={e => e.currentTarget.remove()} />}</span><span><strong>{teamDisplayName(team)}</strong><small>팀 상세 보기</small></span><em>→</em></button>)}
            </section>
          )}
          {!!teamResults.length && (
            <section>
              <h3>팀</h3>
              {teamResults.map(team => (
                <button type="button" key={team.teamId} onClick={() => selectTeam(team.teamId)}>
                  <span className="global-search-icon">
                    {teamDisplayName(team).slice(0, 1)}
                    {logoUrl(team.logoUrl) && (
                      <img src={team.logoUrl} alt="" referrerPolicy="no-referrer" />
                    )}
                  </span>
                  <span>
                    <strong>{teamDisplayName(team)}</strong>
                    <small>팀 상세 보기</small>
                  </span>
                  <em>→</em>
                </button>
              ))}
            </section>
          )}

          {!!players.length && (
            <section>
              <h3>선수</h3>
              {players.map(player => (
                <button type="button" key={player.playerId} onClick={() => selectPlayer(player.playerId)}>
                  <span className="global-search-icon player">
                    {(player.playerName || '?').slice(0, 1)}
                    {photoUrl(player.playerPhotoUrl ?? player.photoUrl) && (
                      <img src={photoUrl(player.playerPhotoUrl ?? player.photoUrl)} alt="" referrerPolicy="no-referrer" />
                    )}
                  </span>
                  <span>
                    <strong>{player.playerName}</strong>
                    <small>{player.team?.teamNameKo ?? player.team?.teamName ?? player.teamNameKo ?? player.teamName ?? '소속팀 정보 없음'}</small>
                  </span>
                  <em>→</em>
                </button>
              ))}
            </section>
          )}

          {!!query.trim() && !loading && !teamResults.length && !players.length && (
            <div className="global-search-empty">“{query.trim()}” 검색 결과가 없습니다.</div>
          )}
        </div>
      )}
    </div>
  );
}
