import { useEffect, useMemo, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  followJournalist,
  getFollowedJournalists,
  getPostSources,
  getPosts,
  getTransferPosts,
  getPostsBySource,
  getPostsByTeam,
  unfollowJournalist
} from '../api/client';
import { demo } from '../demo';
import { POST_SOURCES } from '../constants';
import Pagination from '../components/Pagination';
import PostCard from '../components/PostCard';
import JournalistAvatar from '../components/JournalistAvatar';
import SavedSearches from '../components/SavedSearches';
import LoadingPlaceholder from '../components/LoadingPlaceholder';
import { logoUrl, postTransferFlag, teamDisplayName, text } from '../utils';
import { trackAnalyticsEvent } from '../firebase/analytics';
import { clearReadPosts, isPostRead, markPostsRead } from '../utils/clientStore';
import './PostsPage.css';

const EMPTY_PAGE = {
  posts: [],
  totalPostCount: 0,
  totalPageCount: 0,
  hasNext: false,
  hasPrevious: false
};

const TIME_FILTERS = [
  { value: 'all', label: '전체 기간' },
  { value: '1', label: '24시간' },
  { value: '7', label: '7일' }
];

function isWithinDays(value, days) {
  // 'all' is the visible default filter value. It must not be converted to
  // NaN below, otherwise every post is filtered out on the initial screen.
  if (!days || days === 'all') return true;
  const timestamp = Date.parse(value || '');
  if (Number.isNaN(timestamp)) return false;
  return timestamp >= Date.now() - Number(days) * 24 * 60 * 60 * 1000;
}

function sourceInitials(name, code) {
  const initials = String(name || code || '')
    .split(/\s+|_/)
    .filter(Boolean)
    .map(word => word[0])
    .join('')
    .slice(0, 2);

  return initials.toUpperCase() || 'X';
}

function normalizeSources(values) {
  return values.map(item => {
    const code = item.source || item.code;
    const fallback = POST_SOURCES.find(source => source.code === code);
    const name = item.displayName || fallback?.name || item.xUsername || String(code || '').replaceAll('_', ' ');

    return {
      code,
      name,
      handle: fallback?.handle || item.xUsername || '',
      initials: fallback?.initials || sourceInitials(name, code),
      profileImageUrl: item.profileImageUrl ?? item.profilePhotoUrl ?? item.avatarUrl ?? item.imageUrl ?? item.photoUrl
    };
  }).filter(source => source.code);
}

function normalizePage(response, source) {
  if (!Array.isArray(response?.posts)) {
    throw new Error('예상과 다른 게시물 응답 형식입니다.');
  }

  return {
    posts: response.posts.map(post => ({
      ...post,
      source: post.source || post.journalist || source,
      postCreatedAt: post.postCreatedAt || post.contentCreatedAt || null
    })),
    totalPostCount: Number(response.totalPostCount) || response.posts.length,
    totalPageCount: Number(response.totalPageCount) || 0,
    hasNext: Boolean(response.hasNext),
    hasPrevious: Boolean(response.hasPrevious)
  };
}

function samplePage(posts, page) {
  const pageSize = 50;
  const start = page * pageSize;

  return {
    posts: posts.slice(start, start + pageSize),
    totalPostCount: posts.length,
    totalPageCount: Math.ceil(posts.length / pageSize),
    hasNext: start + pageSize < posts.length,
    hasPrevious: page > 0
  };
}

export default function PostsPage({ sample, teams, selectedTeamId, onSelectedTeamChange, session, onPlayerOpen }) {
  const navigate = useNavigate();
  const location = useLocation();
  const [pageData, setPageData] = useState(EMPTY_PAGE);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [sourceFilter, setSourceFilter] = useState(() => new URLSearchParams(location.search).get('source') || 'all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [timeFilter, setTimeFilter] = useState(() => new URLSearchParams(location.search).get('period') || 'all');
  const [query, setQuery] = useState(() => new URLSearchParams(location.search).get('q') || '');
  const [page, setPage] = useState(0);
  const [sources, setSources] = useState(() => normalizeSources(POST_SOURCES));
  const [followingCodes, setFollowingCodes] = useState([]);
  const [followBusyCode, setFollowBusyCode] = useState('');
  const [followStatus, setFollowStatus] = useState('');
  const [unreadOnly, setUnreadOnly] = useState(false);
  const [readRefresh, setReadRefresh] = useState(0);
  const teamMode = selectedTeamId !== 'all';

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    setSourceFilter(params.get('source') || 'all');
    setQuery(params.get('q') || '');
    setTypeFilter(params.get('type') === 'transfer' ? 'transfer' : 'all');
    setTimeFilter(['1', '7'].includes(params.get('period')) ? params.get('period') : 'all');
  }, [location.search]);

  useEffect(() => {
    if (sample) {
      setSources(normalizeSources(POST_SOURCES));
      return;
    }

    const controller = new AbortController();

    getPostSources(controller.signal)
      .then(response => {
        const nextSources = Array.isArray(response?.sources) ? normalizeSources(response.sources) : [];
        setSources(nextSources.length ? nextSources : normalizeSources(POST_SOURCES));
      })
      .catch(nextError => {
        if (nextError.name !== 'AbortError') setSources(normalizeSources(POST_SOURCES));
      });

    return () => controller.abort();
  }, [sample]);

  useEffect(() => {
    if (!session?.accessToken || sample) {
      setFollowingCodes([]);
      setFollowStatus('');
      return undefined;
    }

    const controller = new AbortController();
    setFollowStatus('');
    getFollowedJournalists(session.accessToken, controller.signal)
      .then(data => setFollowingCodes(
        Array.isArray(data?.memberFollowJournalists)
          ? data.memberFollowJournalists.map(item => item.journalist)
          : []
      ))
      .catch(error => {
        if (error.name !== 'AbortError') setFollowStatus('팔로우 상태를 불러오지 못했습니다.');
      });

    return () => controller.abort();
  }, [sample, session?.accessToken]);

  useEffect(() => {
    setPage(0);
  }, [sample, selectedTeamId, sourceFilter, typeFilter]);

  useEffect(() => {
    const controller = new AbortController();

    async function load() {
      setLoading(true);
      setError('');

      try {
        let response;

        if (sample) {
          const selected = teams.find(team => String(team.teamId) === String(selectedTeamId));
          const allSamplePosts = teamMode
            ? demo.teamPosts[selected?.teamName] || []
            : Object.values(demo.posts).flat();
          const filteredSamplePosts = sourceFilter === 'all'
            ? allSamplePosts
            : allSamplePosts.filter(post => post.source === sourceFilter);

          response = samplePage(typeFilter === 'transfer' ? filteredSamplePosts.filter(post => postTransferFlag(post) === true) : filteredSamplePosts, page);
        } else if (teamMode) {
          response = normalizePage(await getPostsByTeam(selectedTeamId, controller.signal, page));
        } else if (sourceFilter === 'all') {
          response = normalizePage(await (typeFilter === 'transfer' ? getTransferPosts(controller.signal, page) : getPosts(controller.signal, page)));
        } else {
          response = normalizePage(await getPostsBySource(sourceFilter, controller.signal, page), sourceFilter);
        }

        if (!controller.signal.aborted) setPageData(response);
      } catch (nextError) {
        if (nextError.name !== 'AbortError') {
          setPageData(EMPTY_PAGE);
          setError(nextError.message || '게시물을 불러오지 못했습니다.');
        }
      } finally {
        if (!controller.signal.aborted) setLoading(false);
      }
    }

    load();
    return () => controller.abort();
  }, [sample, teamMode, selectedTeamId, sourceFilter, typeFilter, page, teams]);

  const filtered = useMemo(() => pageData.posts
    .filter(post => typeFilter === 'all' || (!sample && !teamMode && sourceFilter === 'all') || postTransferFlag(post) === true)
    .filter(post => isWithinDays(post.postCreatedAt, timeFilter))
    .filter(post => text(post.content).includes(text(query)))
    .filter(post => !unreadOnly || !isPostRead(`post:${post.postId ?? post.externalPostId ?? `${post.source}-${post.postCreatedAt}`}`))
    .sort((a, b) =>
      (Date.parse(b.postCreatedAt) || 0) - (Date.parse(a.postCreatedAt) || 0)
      || String(b.externalPostId || b.postId || '').localeCompare(String(a.externalPostId || a.postId || ''))
    ), [pageData.posts, typeFilter, timeFilter, query, unreadOnly, readRefresh, sample, teamMode, sourceFilter]);

  const unreadCount = useMemo(() => pageData.posts.filter(post => !isPostRead(
    `post:${post.postId ?? post.externalPostId ?? `${post.source}-${post.postCreatedAt}`}`
  )).length, [pageData.posts, readRefresh]);

  const availableTeams = [...teams]
    .sort((a, b) => teamDisplayName(a).localeCompare(teamDisplayName(b), 'ko'));
  const selectedTeam = teamMode
    ? teams.find(team => String(team.teamId) === String(selectedTeamId))
    : null;
  const currentSource = sources.find(source => source.code === sourceFilter);
  const hasPagination = pageData.hasNext || pageData.hasPrevious || pageData.totalPageCount > 1;
  const hasActiveFilters = teamMode || sourceFilter !== 'all' || typeFilter !== 'all' || timeFilter !== 'all' || unreadOnly || query.trim();
  const savedPostParams = new URLSearchParams();
  if (sourceFilter !== 'all') savedPostParams.set('source', sourceFilter);
  if (query.trim()) savedPostParams.set('q', query.trim());
  if (typeFilter === 'transfer') savedPostParams.set('type', 'transfer');
  if (timeFilter !== 'all') savedPostParams.set('period', timeFilter);
  if (teamMode) savedPostParams.set('teamId', selectedTeamId);
  const savedPostPath = `/posts${savedPostParams.size ? `?${savedPostParams}` : ''}`;
  const savedPostLabel = [
    currentSource?.name,
    selectedTeam ? teamDisplayName(selectedTeam) : '',
    query.trim()
  ].filter(Boolean).join(' · ') || '전체 기자 소식';

  function changeSource(nextSource) {
    setSourceFilter(nextSource);
    setTypeFilter('all');
    setTimeFilter('all');
  }

  function resetFilters() {
    setQuery('');
    setTypeFilter('all');
    setUnreadOnly(false);
    onSelectedTeamChange('all');
    changeSource('all');
  }

  function requestLoginForFollow(source) {
    navigate('/login', {
      state: {
        returnTo: `${location.pathname}${location.search}`,
        followJournalist: source.code,
        journalistName: source.name
      }
    });
  }

  async function toggleFollow(source) {
    if (!session?.accessToken) {
      requestLoginForFollow(source);
      return;
    }

    const followed = followingCodes.includes(source.code);
    setFollowBusyCode(source.code);
    setFollowStatus('');
    try {
      if (followed) {
        await unfollowJournalist(session.accessToken, source.code);
        setFollowingCodes(current => current.filter(code => code !== source.code));
        trackAnalyticsEvent('journalist_unfollowed', { journalist: source.code });
      } else {
        await followJournalist(session.accessToken, source.code);
        setFollowingCodes(current => [...new Set([...current, source.code])]);
        trackAnalyticsEvent('journalist_followed', { journalist: source.code });
      }
    } catch (error) {
      setFollowStatus(error.message || '기자 팔로우 설정을 변경하지 못했습니다.');
    } finally {
      setFollowBusyCode('');
    }
  }

  return (
    <section className="journal-page">
      <header className="journal-head">
        <div>
          <p className="eyebrow">TRANSFER JOURNAL</p>
          <h1>기자 소식</h1>
          <p>기자별 축구 소식을 최신순으로 빠르게 확인해 보세요.</p>
        </div>
        <strong>{loading ? '—' : pageData.totalPostCount.toLocaleString()}<span>게시물</span></strong>
      </header>

      <div className="journal-filters">
        <div className="journal-source-tabs">
          <button className={sourceFilter === 'all' ? 'active' : ''} aria-pressed={sourceFilter === 'all'} type="button" onClick={() => changeSource('all')}>전체</button>
          {sources.map(source => (
            <button
              key={source.code}
              className={sourceFilter === source.code ? 'active' : ''}
              aria-pressed={sourceFilter === source.code}
              type="button"
              onClick={() => changeSource(source.code)}
            >
              <JournalistAvatar source={source} className="journal-tab-avatar" />
              {source.name}
            </button>
          ))}
        </div>

        {!sample && (
          <details className={`journal-follow-disclosure ${location.state?.followJournalist ? 'is-returned' : ''}`} open={Boolean(location.state?.followJournalist)}>
            <summary>기자 팔로우 관리 <span>{followingCodes.length ? `${followingCodes.length}명 팔로우 중` : '새 소식 알림 설정'}</span></summary>
            <section className="journal-follow-panel">
              <div className="journal-follow-copy">
                <p className="eyebrow">REPORTER ALERT</p>
                <h2>기자 팔로우</h2>
                <p>{session
                  ? '팔로우한 기자가 새 게시물을 등록하면 이 브라우저로 알림을 보냅니다.'
                  : '로그인하면 신뢰하는 기자를 팔로우하고 새 소식 알림을 받을 수 있어요.'}</p>
              </div>
              <div className="journal-follow-list">
                {sources.map(source => {
                  const followed = followingCodes.includes(source.code);
                  const busy = followBusyCode === source.code;
                  return (
                    <article className="journal-follow-source" key={source.code}>
                      <JournalistAvatar source={source} className="journal-follow-avatar" />
                      <strong>{source.name}</strong>
                      <button
                        type="button"
                        className={followed ? 'following' : ''}
                        onClick={() => toggleFollow(source)}
                        disabled={busy}
                        autoFocus={location.state?.followJournalist === source.code}
                      >
                        {busy ? '처리 중...' : followed ? '팔로우 중' : '팔로우'}
                      </button>
                    </article>
                  );
                })}
              </div>
              {followStatus && <p className="journal-follow-status" role="status">{followStatus}</p>}
            </section>
          </details>
        )}

        <div className="journal-filter-row">
          <label className="journal-team-select">
            <span>팀</span>
            <select value={selectedTeamId} onChange={event => onSelectedTeamChange(event.target.value)}>
              <option value="all">전체 팀</option>
              {availableTeams.map(team => (
                <option value={team.teamId} key={team.teamId}>{teamDisplayName(team)}</option>
              ))}
            </select>
          </label>

          <button
            type="button"
            className={`journal-transfer-only ${typeFilter === 'transfer' ? 'active' : ''}`}
            aria-pressed={typeFilter === 'transfer'}
            onClick={() => setTypeFilter(current => current === 'transfer' ? 'all' : 'transfer')}
          >
            이적 관련만
          </button>

          <div className="journal-time-filter" aria-label="게시물 기간">
            <span>기간</span>
            {TIME_FILTERS.map(option => (
              <button
                key={option.value}
                type="button"
                className={timeFilter === option.value ? 'active' : ''}
                aria-pressed={timeFilter === option.value}
                onClick={() => setTimeFilter(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>

          <label className="search journal-search">
            <span aria-hidden="true">⌕</span>
            <input type="search" value={query} onChange={event => setQuery(event.target.value)} placeholder="소식 검색" aria-label="기자 소식 검색" />
          </label>

          <button type="button" className={`journal-transfer-only ${unreadOnly ? 'active' : ''}`} aria-pressed={unreadOnly} onClick={() => setUnreadOnly(current => !current)}>
            읽지 않은 소식만
          </button>
          {hasActiveFilters && (
            <button type="button" className="journal-reset-filters" onClick={resetFilters}>
              필터 초기화
            </button>
          )}
        </div>

        <SavedSearches scope="posts" label={savedPostLabel} path={savedPostPath} />
        {!!pageData.posts.length && (
          <div className="journal-reading-tools">
            <button type="button" onClick={() => {
              markPostsRead(pageData.posts.map(post => `post:${post.postId ?? post.externalPostId ?? `${post.source}-${post.postCreatedAt}`}`));
              setReadRefresh(value => value + 1);
            }}>현재 페이지 모두 읽음</button>
            <button type="button" onClick={() => { clearReadPosts(); setReadRefresh(value => value + 1); }}>읽음 기록 초기화</button>
          </div>
        )}
      </div>

      {selectedTeam && (
        <div className="journal-team-banner">
          <span>
            {teamDisplayName(selectedTeam).slice(0, 1)}
            {logoUrl(selectedTeam.logoUrl) && <img src={selectedTeam.logoUrl} alt="" referrerPolicy="no-referrer" />}
          </span>
          <div>
            <small>CLUB JOURNAL</small>
            <strong>{teamDisplayName(selectedTeam)}</strong>
          </div>
          <em>{pageData.totalPostCount}건</em>
        </div>
      )}

      {currentSource && sourceFilter !== 'all' && (
        <section className="journal-source-profile">
          <JournalistAvatar source={currentSource} className="journal-source-profile-avatar" />
          <div>
            <p className="eyebrow">REPORTER PROFILE</p>
            <h2>{currentSource.name}</h2>
            <p>{currentSource.handle ? `@${currentSource.handle}` : '기자 소식'} · 최신 게시물을 시간순으로 확인합니다.</p>
          </div>
          <button
            type="button"
            className={followingCodes.includes(currentSource.code) ? 'following' : ''}
            disabled={followBusyCode === currentSource.code}
            onClick={() => toggleFollow(currentSource)}
          >
            {followBusyCode === currentSource.code
              ? '처리 중...'
              : followingCodes.includes(currentSource.code) ? '팔로우 중' : '팔로우'}
          </button>
        </section>
      )}

      <div className="journal-feed-head">
        <div>
          <strong>{selectedTeam ? teamDisplayName(selectedTeam) : currentSource?.name || '전체 소식'}</strong>
          <span>{loading
            ? '불러오는 중'
            : `${filtered.length}건 표시 · 읽지 않은 소식 ${unreadCount}건 · ${page + 1} / ${Math.max(pageData.totalPageCount, 1)} 페이지`}</span>
        </div>
      </div>

      {loading ? (
        <LoadingPlaceholder label="기자 소식을 불러오는 중입니다." />
      ) : filtered.length ? (
        <div className="journal-feed" aria-live="polite">
          {filtered.map(post => (
            <PostCard
              key={`${post.source}-${post.postId ?? post.externalPostId}`}
              post={post}
              sourceProfile={sources.find(source => source.code === post.source)}
              sample={sample}
              onRead={() => setReadRefresh(value => value + 1)}
              onPlayerOpen={onPlayerOpen}
            />
          ))}
        </div>
      ) : (
        <div className={`empty ${error ? 'error' : ''}`}>
          <p>{error || '선택한 조건에 맞는 게시물이 없습니다.'}</p>
          {!error && (
            <button
              type="button"
              className="empty-action"
              onClick={() => {
                resetFilters();
              }}
            >
              모든 기자 소식 보기 →
            </button>
          )}
        </div>
      )}

      {hasPagination && (
        <Pagination
          page={page}
          hasPrevious={pageData.hasPrevious}
          hasNext={pageData.hasNext}
          loading={loading}
          onPage={setPage}
        />
      )}
    </section>
  );
}
