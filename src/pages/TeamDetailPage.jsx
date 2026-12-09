import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { getTeamDetail, getTransfers, getPostsByTeam } from '../api/client';
import TeamMatchesPanel from '../components/TeamMatchesPanel';
import TeamNotificationCard from '../components/TeamNotificationCard';
import ContentActions from '../components/ContentActions';
import PostCard from '../components/PostCard';
import { rememberRecent } from '../utils/clientStore';
import { demo } from '../demo';
import { POST_SOURCES } from '../constants';
import {
  displayDate,
  leagueName,
  logoUrl,
  photoUrl,
  teamDisplayName,
  teamLeague,
  typeLabel
} from '../utils';
import './TeamDetailPage.css';
import './TeamTransfers.css';

const POSITION_ORDER = ['GK', 'DF', 'MF', 'FW'];
const RECENT_TEAMS_KEY = 'veyro.recent-teams';

function getPostSource(post) {
  return POST_SOURCES.find(source => source.code === (post.source || post.journalist));
}

function postTimestamp(post) {
  const value = post?.postCreatedAt
    ?? post?.contentCreatedAt
    ?? post?.createdAt
    ?? post?.publishedAt;

  const timestamp = Date.parse(value);
  if (Number.isFinite(timestamp)) return timestamp;

  // 날짜가 누락된 오래된 데이터끼리는 신규 PK를 우선 보여준다.
  const postId = Number(post?.postId);
  return Number.isFinite(postId) ? postId : 0;
}

function positionOf(player) {
  const raw = String(
    player.position
    ?? player.positionCode
    ?? player.playerPosition
    ?? ''
  ).toUpperCase();

  if (raw.includes('GOAL') || raw === 'G') return 'GK';
  if (raw.includes('DEF') || raw === 'D') return 'DF';
  if (raw.includes('MID') || raw === 'M') return 'MF';
  if (raw.includes('ATT') || raw.includes('FOR') || raw === 'F') return 'FW';
  return '';
}

function transferFee(move) {
  const raw = move?.fee ?? move?.transferFee;
  return typeof raw === 'string' && raw.trim() ? raw.trim() : '비공개';
}

function resolveTeamName(name, ko, teams) {
  if (ko) return ko;
  const found = teams.find(team => team.teamName === name);
  return found ? teamDisplayName(found) : (name || '—');
}

function TeamTransferRow({ move, direction, teams, currentTeamName, onPlayerOpen }) {
  const otherName = direction === 'in'
    ? resolveTeamName(move.outTeamName, move.outTeamNameKo, teams)
    : resolveTeamName(move.inTeamName, move.inTeamNameKo, teams);

  return (
    <button
      className="team-transfer-row"
      type="button"
      onClick={() => move.playerId && onPlayerOpen(Number(move.playerId))}
    >
      <span className="team-transfer-player">
        {(move.playerName || '?').slice(0, 1)}
        {photoUrl(move.photoUrl) && (
          <img src={move.photoUrl} alt="" loading="lazy" referrerPolicy="no-referrer" />
        )}
      </span>

      <span className="team-transfer-copy">
        <strong>{move.playerName}</strong>
        <small>
          {direction === 'in'
            ? `${otherName} → ${currentTeamName}`
            : `${currentTeamName} → ${otherName}`}
        </small>
      </span>

      <span className="team-transfer-meta">
        <strong>{transferFee(move)}</strong>
        <small>{displayDate(move.date)} · {typeLabel(move.type)}</small>
      </span>
    </button>
  );
}

export default function TeamDetailPage({ sample, teams, session, onSelectTeamPosts, onPlayerOpen }) {
  const { teamId } = useParams();
  const navigate = useNavigate();
  const id = Number(teamId);
  const [state, setState] = useState({ loading: true, error: '', data: null });
  const [activeTab, setActiveTab] = useState('overview');
  const [rosterQuery, setRosterQuery] = useState('');

  useEffect(() => { setRosterQuery(''); setActiveTab('overview'); }, [id]);

  useEffect(() => {
    if (!Number.isSafeInteger(id) || id < 1) {
      setState({ loading: false, error: '팀 정보를 찾을 수 없습니다.', data: null });
      return;
    }

    const controller = new AbortController();

    async function load() {
      setState({ loading: true, error: '', data: null });

      try {
        let data;
        let transfers = [];

        if (sample) {
          const selected = teams.find(team => Number(team.teamId) === id);
          if (!selected) throw new Error('클럽을 찾을 수 없습니다.');

          data = {
            teams: {
              ...selected,
              teamPlayerCount: (demo.teamPlayers[selected.teamName] || []).length
            },
            players: { teamPlayers: demo.teamPlayers[selected.teamName] || [] },
            posts: { posts: demo.teamPosts[selected.teamName] || [] }
          };

          transfers = demo.transfers.filter(move =>
            move.inTeamName === selected.teamName
            || move.outTeamName === selected.teamName
          );
        } else {
          const [detailResult, transferResult, postsResult] = await Promise.allSettled([
            getTeamDetail(id, controller.signal),
            getTransfers(
              { page: 0, keyWord: '', leagueCode: '', teamId: id },
              controller.signal
            ),
            getPostsByTeam(id, controller.signal)
          ]);

          if (detailResult.status !== 'fulfilled') throw detailResult.reason;

          data = detailResult.value;
          if (postsResult.status === 'fulfilled' && Array.isArray(postsResult.value?.posts)) {
            data = { ...data, posts: postsResult.value };
          }

          if (
            transferResult.status === 'fulfilled'
            && Array.isArray(transferResult.value.transfers)
          ) {
            transfers = transferResult.value.transfers;
          }
        }

        if (!data.teams || !Array.isArray(data.players?.teamPlayers) || !Array.isArray(data.posts?.posts)) {
          throw new Error('예상과 다른 클럽 상세 응답 형식입니다.');
        }

        if (controller.signal.aborted) return;
        setState({
          loading: false,
          error: '',
          data: { ...data, transfers }
        });
      } catch (error) {
        if (!controller.signal.aborted && error.name !== 'AbortError') {
          setState({ loading: false, error: error.message, data: null });
        }
      }
    }

    load();
    return () => controller.abort();
  }, [id, sample, teams]);

  useEffect(() => {
    const team = state.data?.teams;
    if (!team?.teamId || !teamDisplayName(team)) return;

    try {
      const previous = JSON.parse(localStorage.getItem(RECENT_TEAMS_KEY) || '[]');
      const next = [
        { teamId: team.teamId, teamName: teamDisplayName(team), logoUrl: team.logoUrl, leagueCode: team.leagueCode },
        ...(Array.isArray(previous) ? previous : []).filter(item => String(item.teamId) !== String(team.teamId))
      ].slice(0, 4);
      localStorage.setItem(RECENT_TEAMS_KEY, JSON.stringify(next));
      rememberRecent({
        key: `team:${team.teamId}`,
        type: 'team',
        title: teamDisplayName(team),
        imageUrl: logoUrl(team.logoUrl),
        path: `/teams/${team.teamId}`
      });
    } catch {
      // 최근 본 팀은 편의 기능이므로 저장소를 사용할 수 없어도 페이지는 그대로 표시한다.
    }
  }, [state.data]);

  function selectTab(tab, targetId) {
    setActiveTab(tab);
    document.getElementById(targetId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const content = useMemo(() => {
    if (!state.data) return null;

    const team = state.data.teams;
    const known = teams.find(item => String(item.teamId) === String(team.teamId));
    const league = known ? teamLeague(known) : teamLeague(team);

    const roster = [...state.data.players.teamPlayers]
      .sort((a, b) => String(a.playerName || '').localeCompare(String(b.playerName || ''), 'ko'));

    const news = [...state.data.posts.posts]
      .sort((a, b) => postTimestamp(b) - postTimestamp(a));

    const transfers = [...(state.data.transfers || [])]
      .sort((a, b) => String(b.date || '').localeCompare(String(a.date || '')));

    const inbound = transfers.filter(move =>
      String(move.inTeamId ?? '') === String(team.teamId)
      || move.inTeamName === team.teamName
    );

    const outbound = transfers.filter(move =>
      String(move.outTeamId ?? '') === String(team.teamId)
      || move.outTeamName === team.teamName
    );

    return { team, league, roster, news, transfers, inbound, outbound };
  }, [state.data, teams]);

  if (state.loading) {
    return (
      <section className="view">
        <div className="team-detail-back">
          <button type="button" onClick={() => navigate('/teams')}>← 클럽 목록</button>
        </div>
        <div className="empty">클럽 정보를 불러오는 중...</div>
      </section>
    );
  }

  if (state.error || !content) {
    return (
      <section className="view">
        <div className="team-detail-back">
          <button type="button" onClick={() => navigate('/teams')}>← 클럽 목록</button>
        </div>
        <div className="empty error">{state.error || '클럽 정보를 표시할 수 없습니다.'}</div>
      </section>
    );
  }

  const { team, league, roster, news, transfers, inbound, outbound } = content;
  const picture = logoUrl(team.logoUrl);
  const count = Number.isSafeInteger(team.teamPlayerCount) && team.teamPlayerCount >= 0
    ? team.teamPlayerCount
    : roster.length;

  const latest = news.slice(0, 8);
  const visibleRoster = roster.filter(player => String(player.playerName || '').toLocaleLowerCase().includes(rosterQuery.trim().toLocaleLowerCase()));

  const groupedPlayers = POSITION_ORDER
    .map(position => ({
      position,
      players: visibleRoster.filter(player => positionOf(player) === position)
    }))
    .filter(group => group.players.length);

  const unknownPlayers = visibleRoster.filter(player => !positionOf(player));

  return (
    <section className="view team-detail-view">
      <div className="team-detail-back">
        <button type="button" onClick={() => navigate('/teams')}>← 클럽 목록</button>
      </div>

      <header className="team-detail-hero" id="team-overview">
        <div className="team-detail-hero-pattern" aria-hidden="true" />

        <div className="team-detail-brand">
          <div className="team-detail-logo">
            {teamDisplayName(team).slice(0, 1)}
            {picture && (
              <img
                src={picture}
                alt=""
                referrerPolicy="no-referrer"
              />
            )}
          </div>

          <div>
            <p className="team-detail-kicker">CLUB PROFILE {sample ? '/ SAMPLE' : ''}</p>
            <h1>{teamDisplayName(team)}</h1>
            <div className="team-detail-meta">
              <span>{leagueName(league)}</span>
              <span>선수 {count.toLocaleString()}명</span>
            </div>
          </div>
        </div>

        <div className="team-detail-hero-stats" aria-label="불러온 구단 데이터">
          <div><strong>{transfers.length.toLocaleString()}</strong><span>최근 이적</span></div>
          <div><strong>{news.length.toLocaleString()}</strong><span>최근 소식</span></div>
          <div><strong>{count.toLocaleString()}</strong><span>선수단</span></div>
        </div>
        <div className="team-detail-hero-actions">
          {!sample && <TeamNotificationCard team={team} session={session} />}
          <div className="team-detail-quick-actions">
            <ContentActions compact item={{
              key: `team:${team.teamId}`, type: 'team',
              title: `${teamDisplayName(team)} 팀 상세`,
              summary: `${leagueName(league)} · 선수 ${roster.length}명 · 관련 이적 ${transfers.length}건`,
              path: `/teams/${team.teamId}`
            }} />
          </div>
        </div>
      </header>

      <nav className="team-detail-tabs" aria-label="팀 상세 바로가기">
        <button className={activeTab === 'overview' ? 'active' : ''} aria-pressed={activeTab === 'overview'} type="button" onClick={() => selectTab('overview', 'team-overview')}>개요</button>
        <button className={activeTab === 'transfers' ? 'active' : ''} aria-pressed={activeTab === 'transfers'} type="button" onClick={() => selectTab('transfers', 'team-transfers')}>이적 <span>{transfers.length}</span></button>
        <button className={activeTab === 'news' ? 'active' : ''} aria-pressed={activeTab === 'news'} type="button" onClick={() => selectTab('news', 'team-news')}>소식 <span>{news.length}</span></button>
        <button className={activeTab === 'squad' ? 'active' : ''} aria-pressed={activeTab === 'squad'} type="button" onClick={() => selectTab('squad', 'team-squad')}>선수단 <span>{roster.length}</span></button>
      </nav>

      {!sample && <TeamMatchesPanel teamId={team.teamId} teams={teams} />}

      <section className="team-transfer-section" id="team-transfers">
        <div className="team-transfer-head">
          <div>
            <p className="eyebrow">RECENT TRANSFERS</p>
            <h2>관련 이적</h2>
            <p>{teamDisplayName(team)}의 최근 영입과 방출을 확인하세요.</p>
          </div>

          <Link to={`/transfers?teamId=${team.teamId}`}>
            전체 이적 보기 →
          </Link>
        </div>

        {transfers.length ? (
          <div className="team-transfer-columns">
            <div className="team-transfer-column inbound">
              <div className="team-transfer-column-head">
                <strong>영입</strong>
                <span>{inbound.length}</span>
              </div>

              <div className="team-transfer-list">
                {inbound.slice(0, 5).map((move, index) => (
                  <TeamTransferRow
                    key={`in-${move.playerId ?? move.playerName}-${move.date}-${index}`}
                    move={move}
                    direction="in"
                    teams={teams}
                    currentTeamName={teamDisplayName(team)}
                    onPlayerOpen={onPlayerOpen}
                  />
                ))}
                {!inbound.length && <p>최근 영입 기록이 없습니다.</p>}
              </div>
            </div>

            <div className="team-transfer-column outbound">
              <div className="team-transfer-column-head">
                <strong>방출</strong>
                <span>{outbound.length}</span>
              </div>

              <div className="team-transfer-list">
                {outbound.slice(0, 5).map((move, index) => (
                  <TeamTransferRow
                    key={`out-${move.playerId ?? move.playerName}-${move.date}-${index}`}
                    move={move}
                    direction="out"
                    teams={teams}
                    currentTeamName={teamDisplayName(team)}
                    onPlayerOpen={onPlayerOpen}
                  />
                ))}
                {!outbound.length && <p>최근 방출 기록이 없습니다.</p>}
              </div>
            </div>
          </div>
        ) : (
          <div className="team-detail-empty">
            이 클럽에 연결된 최근 이적 기록이 없습니다.
          </div>
        )}
      </section>

      <div className="team-detail-layout">
        <main className="team-detail-main">
          <section className="team-news-section" id="team-news">
            <div className="team-detail-section-head">
              <div>
                <p className="eyebrow">TRANSFER JOURNAL</p>
                <h2>최신 구단 소식</h2>
                <p>{teamDisplayName(team)}에 연결된 최신 기자 소식입니다.</p>
              </div>

              {(
                <button
                  className="team-detail-more"
                  type="button"
                  onClick={() => onSelectTeamPosts(String(team.teamId))}
                >
                  전체 소식 보기 ↗
                </button>
              )}
            </div>

            {latest.length ? (
              <div className="journal-page team-news-feed">
                <div className="journal-feed">
                  {latest.map((post, index) => (
                    <PostCard key={post.postId ?? post.externalPostId ?? index}
                      post={{ ...post, postCreatedAt: post.postCreatedAt ?? post.contentCreatedAt ?? post.createdAt ?? post.publishedAt }}
                      sourceProfile={getPostSource(post)} sample={sample} onPlayerOpen={onPlayerOpen} />
                  ))}
                </div>
                <p className="team-news-count">최근 {latest.length}건 표시</p>
              </div>
            ) : (
              <div className="team-detail-empty">이 클럽에 연결된 소식이 아직 없습니다.</div>
            )}
          </section>
        </main>

        <aside className="team-detail-sidebar">
          <section className="team-roster-panel" id="team-squad">
            <div className="team-roster-head">
              <div>
                <p className="eyebrow">THE SQUAD</p>
                <h2>선수 명단</h2>
              </div>
              <strong>{roster.length}</strong>
            </div>

            <label className="team-roster-search"><span>선수 검색</span><input type="search" value={rosterQuery} onChange={event => setRosterQuery(event.target.value)} placeholder="선수 이름 검색" /></label>
            {visibleRoster.length ? (
              <div className="team-roster-content">
                {groupedPlayers.map(group => (
                  <div className="team-roster-group" key={group.position}>
                    <div className="team-roster-group-title">
                      <span>{group.position}</span>
                      <small>{group.players.length}</small>
                    </div>

                    {group.players.map(player => (
                      <button className="team-roster-player" type="button" key={player.playerId} onClick={() => onPlayerOpen(Number(player.playerId))}>
                        <span className="team-roster-avatar">
                          {(player.playerName || '?').slice(0, 1)}
                          {photoUrl(player.photoUrl) && (
                            <img
                              src={player.photoUrl}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </span>

                        <div>
                          <strong>{player.playerName}</strong>
                          
                        </div>
                      </button>
                    ))}
                  </div>
                ))}

                {!!unknownPlayers.length && (
                  <div className="team-roster-group">
                    <div className="team-roster-group-title">
                      <span>선수</span>
                      <small>{unknownPlayers.length}</small>
                    </div>

                    {unknownPlayers.map(player => (
                      <button className="team-roster-player" type="button" key={player.playerId} onClick={() => onPlayerOpen(Number(player.playerId))}>
                        <span className="team-roster-avatar">
                          {(player.playerName || '?').slice(0, 1)}
                          {photoUrl(player.photoUrl) && (
                            <img
                              src={player.photoUrl}
                              alt=""
                              loading="lazy"
                              referrerPolicy="no-referrer"
                            />
                          )}
                        </span>

                        <div>
                          <strong>{player.playerName}</strong>
                          
                        </div>
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="team-detail-empty compact">
                {roster.length ? "검색 결과가 없습니다." : "아직 등록된 소속 선수가 없습니다."}
              </div>
            )}
          </section>
        </aside>
      </div>
    </section>
  );
}
