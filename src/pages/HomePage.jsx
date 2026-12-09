import EntityMedia from '../components/EntityMedia';
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { getFavoriteTeams, getTransferPosts, getTransfers, getTeam } from '../api/client';
import { demo } from '../demo';
import { POST_SOURCES } from '../constants';
import { clearBookmarks, clearRecentItems, dismiss, hasDismissed, readBookmarks, readRecentItems, removeBookmark } from '../utils/clientStore';
import WeeklyMatches from '../components/WeeklyMatches';
import PwaInstallPrompt from '../components/PwaInstallPrompt';
import JournalistAvatar from '../components/JournalistAvatar';
import {
  displayDate,
  formatPostDate,
  logoUrl,
  photoUrl,
  postTransferFlag,
  teamDisplayName
} from '../utils';
import './HomePage.css';
import './HomeFeature.css';

function normalizeSources(values) {
  return values.map(item => {
    const code = item.source || item.code;
    const fallback = POST_SOURCES.find(source => source.code === code);
    return {
      code,
      name: item.displayName || fallback?.name || item.xUsername || String(code || '').replaceAll('_', ' '),
      handle: item.xUsername || fallback?.handle || '',
      initials: fallback?.initials || String(code || 'TT').split('_').map(value => value[0]).join('').slice(0, 2),
      profileImageUrl: item.profileImageUrl ?? item.profilePhotoUrl ?? item.avatarUrl ?? item.imageUrl ?? item.photoUrl
    };
  }).filter(source => source.code);
}

const RECENT_TEAMS_KEY = 'veyro.recent-teams';

function readRecentTeams() {
  try {
    const value = JSON.parse(localStorage.getItem(RECENT_TEAMS_KEY) || '[]');
    return Array.isArray(value) ? value.slice(0, 4) : [];
  } catch {
    return [];
  }
}

export default function HomePage({ sample, teams, refreshKey, session, onPlayerOpen }) {
  const [state, setState] = useState({
    loading: true,
    transfers: [],
    posts: [],
    sources: POST_SOURCES,
    error: ''
  });
  const [desk, setDesk] = useState({ loading: Boolean(session), favorites: [], posts: [], recent: readRecentTeams() });
  const [bookmarks, setBookmarks] = useState(() => readBookmarks());
  const [recentItems, setRecentItems] = useState(() => readRecentItems());
  const [showStarter, setShowStarter] = useState(() => !hasDismissed('starter-guide'));

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setState(current => ({ ...current, loading: true, error: '', postError: '' }));

      try {
        if (sample) {
          const posts = Object.entries(demo.posts || {})
            .flatMap(([source, values]) => values.map(post => ({ ...post, source })));

          setState({
            loading: false,
            transfers: demo.transfers.slice(0, 6),
            posts: posts.filter(post => postTransferFlag(post) === true).slice(0, 6),
            sources: POST_SOURCES,
            error: ''
          });
          return;
        }

        const [transferResult, postResult] = await Promise.allSettled([
          getTransfers({ page: 0, keyWord: '', leagueCode: '', teamId: '' }, controller.signal),
          getTransferPosts(controller.signal)
        ]);
        if (controller.signal.aborted) return;

        const transfers = transferResult.status === 'fulfilled' && Array.isArray(transferResult.value?.transfers)
          ? transferResult.value.transfers : [];
        const posts = postResult.status === 'fulfilled' && Array.isArray(postResult.value?.posts)
          ? postResult.value.posts : [];
        setState({
          loading: false, transfers, posts, sources: POST_SOURCES,
          postError: postResult.status === 'rejected' ? '이적 소식을 불러오지 못했습니다.' : '',
          error: transferResult.status === 'rejected' ? '공식 이적 기록을 불러오지 못했습니다.' : ''
        });
      } catch (error) {
        if (error.name !== 'AbortError') {
          setState({ loading: false, transfers: [], posts: [], error: error.message });
        }
      }
    }

    load();
    return () => controller.abort();
  }, [sample, refreshKey]);

  useEffect(() => {
    if (!session?.accessToken || sample) {
      setDesk(current => ({ ...current, loading: false, favorites: [], posts: [], recent: readRecentTeams() }));
      return undefined;
    }

    const controller = new AbortController();
    setDesk(current => ({ ...current, loading: true, recent: readRecentTeams() }));

    getFavoriteTeams(session.accessToken, controller.signal)
      .then(data => {
        if (controller.signal.aborted) return;
        setDesk({
          loading: false,
          favorites: Array.isArray(data?.teamDetails) ? data.teamDetails : [],
          posts: Array.isArray(data?.postDetails) ? data.postDetails : [],
          recent: readRecentTeams()
        });
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setDesk(current => ({ ...current, loading: false, recent: readRecentTeams() }));
        }
      });

    return () => controller.abort();
  }, [sample, session?.accessToken]);

  useEffect(() => {
    const refresh = () => {
      setBookmarks(readBookmarks());
      setRecentItems(readRecentItems());
    };
    window.addEventListener('veyro-client-store', refresh);
    return () => window.removeEventListener('veyro-client-store', refresh);
  }, []);

  const transferGroups = useMemo(() => {
    const seen = new Set();
    return state.transfers
      .filter(item => {
        const key = item.playerId ?? item.playerName;
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      })
      .slice(0, 5);
  }, [state.transfers]);

  const [shortcutMetadata, setShortcutMetadata] = useState({});
  const shortcutTeams = useMemo(() => {
    const byId = new Map();
    for (const club of [...desk.favorites, ...desk.recent, ...teams]) {
      if (club?.teamId == null) continue;
      const id = String(club.teamId);
      const previous = byId.get(id) || {};
      const resolved = shortcutMetadata[id] || {};
      byId.set(id, {
        ...previous, ...club, ...resolved,
        logoUrl: [resolved.logoUrl, club.logoUrl, previous.logoUrl].map(logoUrl).find(Boolean) || null
      });
    }
    return [...byId.values()].slice(0, 8);
  }, [desk.favorites, desk.recent, teams, shortcutMetadata]);
  const missingShortcutIds = sample ? '' : shortcutTeams.filter(team => !logoUrl(team.logoUrl) && !Object.hasOwn(shortcutMetadata, String(team.teamId))).map(team => String(team.teamId)).join(',');
  useEffect(() => {
    if (!missingShortcutIds) return;
    const controller = new AbortController();
    Promise.allSettled(missingShortcutIds.split(',').map(async id => {
      const club = await getTeam(id, controller.signal);
      return [id, club?.teamId != null ? club : {}];
    })).then(results => {
      if (controller.signal.aborted) return;
      setShortcutMetadata(previous => ({ ...previous, ...Object.fromEntries(results.filter(result => result.status === 'fulfilled').map(result => result.value)) }));
    });
    return () => controller.abort();
  }, [missingShortcutIds, refreshKey]);
  const findTeam = name => {
    const matches = teams.filter(team => team.teamName === name);
    return matches.length === 1 ? matches[0] : null;
  };

  const teamName = (name, ko) => {
    if (ko) return ko;
    const team = findTeam(name);
    return team ? teamDisplayName(team) : name;
  };

  return (
    <section className="home-page">
      <WeeklyMatches sample={sample} teams={teams} favorites={desk.favorites} refreshKey={refreshKey} />
      <section className="home-newsroom" aria-label="오늘의 축구 브리핑">
        <header className="home-newsroom-head">
          <div>
            <p className="eyebrow">TODAY'S FOOTBALL DESK</p>
            <h1>최신 이적 소식</h1>
          </div>
          <Link to="/posts?type=transfer">전체 소식 →</Link>
        </header>

        <div className="home-newsroom-grid">
          <section className="home-newsroom-stream">
            <div aria-busy={state.loading}>
              {state.loading && !state.posts.length && <p className="home-newsroom-stream-empty" role="status">최신 소식을 불러오는 중입니다.</p>}
              {state.posts.slice(0, 6).map((post, index) => {
                const source = state.sources.find(item => item.code === post.source);
                const postId = post.postId ?? post.id;
                return (
                  <Link to={postId ? `/posts/${postId}` : '/posts'} key={`${post.source}-${postId ?? index}`}>
                    <JournalistAvatar source={source || { initials: 'TT' }} />
                    <span><strong>{source?.name || 'TransferTracker'}</strong><small>{post.content || '새로운 기자 소식'}</small></span>
                    <time>{formatPostDate(post.postCreatedAt)}</time>
                  </Link>
                );
              })}
              {!state.loading && !state.posts.length && <p className="home-newsroom-stream-empty">{state.postError || '표시할 새 소식이 없습니다.'}</p>}
            </div>
          </section>

          <aside className="home-newsroom-side">
            <Link className="home-newsroom-personal" to={session ? '/account' : '/teams'}>
              <span>{session ? 'MY VEYRO' : 'CLUB DIRECTORY'}</span>
              <strong>{session ? desk.favorites.length ? `관심 팀 ${desk.favorites.length}개` : '관심 팀을 추가해 보세요' : '좋아하는 팀 찾기'}</strong>
              <small>{session ? '내 소식 모아보기 →' : '팀 · 선수 · 이적 소식 보기 →'}</small>
            </Link>
            <div className="home-newsroom-explore">
              <p className="eyebrow">EXPLORE</p>
              <h2>원하는 방식으로 살펴보기</h2>
              <Link to="/teams">팀 둘러보기 <b>→</b></Link>
              <Link to="/players">선수 찾아보기 <b>→</b></Link>
              <Link to="/transfers">이적 현황 보기 <b>→</b></Link>
            </div>
          </aside>
        </div>
      </section>

      {!session && showStarter && (
        <section className="home-starter" aria-label="VEYRO 시작 안내">
          <div>
            <p className="eyebrow">START HERE</p>
            <h2>처음이신가요? 1분이면 준비돼요.</h2>
            <p>관심 있는 팀과 기자를 먼저 등록하면 필요한 소식만 빠르게 확인할 수 있습니다.</p>
          </div>
          <ol>
            <li><span>01</span><Link to="/teams">팀을 찾아 상세 보기</Link></li>
            <li><span>02</span>{session ? <Link to="/account">관심 팀 추가하기</Link> : <Link to="/signup">무료 계정 만들기</Link>}</li>
            <li><span>03</span><Link to="/posts">기자 팔로우와 알림 준비</Link></li>
          </ol>
          <button type="button" onClick={() => { dismiss('starter-guide'); setShowStarter(false); }}>안내 닫기</button>
        </section>
      )}

      <PwaInstallPrompt />

      {state.error && <div className="posts-notice">{state.error}</div>}

      {session && (
        <section className="home-desk" aria-label="내 이적 데스크">
          <div className="home-desk-head">
            <div>
              <p className="eyebrow">MY TRANSFER DESK</p>
              <h2>{session.loginId}님, 오늘 확인할 소식</h2>
              <p>관심 팀과 최근 본 클럽의 업데이트를 빠르게 이어서 확인하세요.</p>
            </div>
            <Link to="/account">내 데스크 열기 →</Link>
          </div>

          <div className="home-desk-grid">
            <div className="home-desk-block">
              <div className="home-desk-block-head"><strong>관심 팀</strong><span>{desk.favorites.length}</span></div>
              {desk.loading ? (
                <p className="home-desk-muted">내 팀을 불러오는 중입니다.</p>
              ) : desk.favorites.length ? (
                <div className="home-desk-teams">
                  {desk.favorites.slice(0, 4).map(team => (
                    <Link to={`/teams/${team.teamId}`} key={team.teamId}>
                      <EntityMedia className="home-entity-icon" name={teamDisplayName(team)} url={logoUrl(team.logoUrl)} />
                      <strong>{team.teamName}</strong>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="home-desk-muted">관심 팀을 추가하면 관련 소식이 이곳에 모입니다. <Link to="/teams">팀 찾기 →</Link></p>
              )}
            </div>

            <div className="home-desk-block">
              <div className="home-desk-block-head"><strong>새 팀 소식</strong><span>{desk.posts.length}</span></div>
              {desk.posts.length ? (
                <div className="home-desk-posts">
                  {desk.posts.slice(0, 3).map(post => (
                    <Link to={`/posts?teamId=${post.teamId}`} key={`${post.teamId}-${post.postId}`}>
                      <strong>{post.postContent}</strong>
                      <small>{post.teamName || '관련 팀 소식'} · 상세 보기 →</small>
                    </Link>
                  ))}
                </div>
              ) : (
                <p className="home-desk-muted">새 소식이 도착하면 여기에서 바로 이어볼 수 있어요.</p>
              )}
            </div>

            <div className="home-desk-block">
              <div className="home-desk-block-head"><strong>최근 본 팀</strong><span>{desk.recent.length}</span></div>
              {desk.recent.length ? (
                <div className="home-desk-recent">
                  {desk.recent.map(team => <Link to={`/teams/${team.teamId}`} key={team.teamId}><EntityMedia className="home-entity-icon" name={team.teamName} url={logoUrl(teams.find(t=>String(t.teamId)===String(team.teamId))?.logoUrl || team.logoUrl)} /><strong>{team.teamName}</strong></Link>)}
                </div>
              ) : (
                <p className="home-desk-muted">팀 상세를 둘러보면 최근 본 팀이 여기에 표시됩니다.</p>
              )}
            </div>
          </div>
        </section>
      )}

      {!!bookmarks.length && (
        <section className="home-saved" aria-label="나중에 보기">
          <div className="home-panel-head">
            <div>
              <p className="eyebrow">READ LATER</p>
              <h2>나중에 보기</h2>
            </div>
            <span>{bookmarks.length}개 저장됨</span>
            <button className="home-saved-clear" type="button" onClick={() => clearBookmarks()}>모두 비우기</button>
          </div>
          <div className="home-saved-list">
            {bookmarks.slice(0, 4).map(item => (
              <article key={item.key}>
                <Link to={item.path || '/posts'}>
                  <small>{item.type === 'post' ? '기자 소식' : '저장한 콘텐츠'}</small>
                  <strong>{item.title}</strong>
                  <span>다시 보기 →</span>
                </Link>
                <button type="button" onClick={() => removeBookmark(item.key)}>삭제</button>
              </article>
            ))}
          </div>
        </section>
      )}

      {!!recentItems.length && (
        <section className="home-recent-items" aria-label="최근 본 콘텐츠">
          <div className="home-panel-head"><div><p className="eyebrow">CONTINUE EXPLORING</p><h2>최근 본 콘텐츠</h2></div><span>{recentItems.length}개</span><button className="home-saved-clear" type="button" onClick={() => clearRecentItems()}>비우기</button></div>
          <div>{recentItems.slice(0, 6).map(item => <Link to={item.path || '/'} key={item.key}><EntityMedia className="home-recent-icon" portrait={item.type==='player'} name={item.title} url={item.type==='team'?logoUrl(item.imageUrl || teams.find(t=>`team:${t.teamId}`===item.key)?.logoUrl):item.type==='player'?photoUrl(item.imageUrl):null}/><div className="home-recent-copy"><small>{item.type === 'team' ? '팀' : item.type === 'player' ? '선수' : '콘텐츠'}</small><strong>{item.title}</strong><span>이어 보기 →</span></div></Link>)}</div>
        </section>
      )}

      <div className="home-grid home-grid-single">
        <section className="home-panel">
          <div className="home-panel-head">
            <div>
              <p className="eyebrow">LATEST TRANSFERS</p>
              <h2>공식 이적 기록</h2>
            </div>
            <Link to="/transfers">전체 보기 →</Link>
          </div>

          <div className="home-transfer-list">
            {transferGroups.length ? transferGroups.map(item => {
              const from = findTeam(item.outTeamName);
              const to = findTeam(item.inTeamName);

              return (
                <button
                  type="button"
                  key={`${item.playerId}-${item.date}-${item.inTeamName}`}
                  onClick={() => item.playerId && onPlayerOpen(Number(item.playerId))}
                >
                  <div className="home-transfer-player">
                    <span>{(item.playerName || '?').slice(0,1)}</span>
                    {photoUrl(item.photoUrl) && <img src={item.photoUrl} alt="" referrerPolicy="no-referrer" />}
                  </div>
                  <div className="home-transfer-name">
                    <strong>{item.playerName}</strong>
                    <small>{displayDate(item.date)}</small>
                  </div>
                  <div className="home-transfer-club">
                    {from && logoUrl(from.logoUrl) && <img src={from.logoUrl} alt="" referrerPolicy="no-referrer" />}
                    <span>{teamName(item.outTeamName, item.outTeamNameKo)}</span>
                  </div>
                  <span className="home-transfer-arrow">→</span>
                  <div className="home-transfer-club">
                    {to && logoUrl(to.logoUrl) && <img src={to.logoUrl} alt="" referrerPolicy="no-referrer" />}
                    <span>{teamName(item.inTeamName, item.inTeamNameKo)}</span>
                  </div>
                </button>
              );
            }) : (
              <div className="home-empty">{state.loading ? '불러오는 중...' : '이적 데이터가 없습니다.'}</div>
            )}
          </div>
        </section>


      </div>

      <section className="home-clubs">
        <div className="home-panel-head">
          <div>
            <p className="eyebrow">CLUB DIRECTORY</p>
            <h2>클럽 바로가기</h2>
          </div>
          <Link to="/teams">전체 팀 보기 →</Link>
        </div>
        <div className="home-club-list">
          {shortcutTeams.map(team => (
            <Link to={`/teams/${team.teamId}`} key={team.teamId}>
              <EntityMedia className="home-entity-icon" name={teamDisplayName(team)} url={logoUrl(team.logoUrl)} />
              <strong>{teamDisplayName(team)}</strong>
            </Link>
          ))}
        </div>
      </section>
    </section>
  );
}
