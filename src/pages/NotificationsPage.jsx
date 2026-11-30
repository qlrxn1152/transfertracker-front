import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { getNotifications, markNotificationRead, markAllNotificationsRead, deleteNotification, deleteAllNotifications } from '../api/client';
import '../components/NotificationInbox.css';

const labels = { JOURNALIST: '기자 소식', TEAM: '관심 팀', PLAYER: '관심 선수' };
const icons = { JOURNALIST: '▤', TEAM: '◇', PLAYER: '♙' };
const changed = () => window.dispatchEvent(new Event('veyro:notifications-changed'));
function formatDate(value) {
  const date = new Date(value);
  return Number.isFinite(date.getTime()) ? new Intl.DateTimeFormat('ko-KR', {
    month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Seoul'
  }).format(date) : '';
}

export default function NotificationsPage({ session, sessionReady }) {
  if (!sessionReady) return <section className="view"><div className="empty">로그인 상태 확인 중...</div></section>;
  if (!session) return <section className="view notification-page"><h1>알림함</h1>
    <div className="empty">로그인하면 관심 팀·선수·기자의 소식을 확인할 수 있습니다.<p><Link to="/login" state={{ returnTo: '/notifications' }}>로그인하기 →</Link></p></div>
  </section>;
  return <Inbox key={session.memberId} session={session} />;
}

function Inbox({ session }) {
  const navigate = useNavigate();
  const [unread, setUnread] = useState(false);
  const [rows, setRows] = useState([]);
  const [cursor, setCursor] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [revision, setRevision] = useState(0);
  const requestRef = useRef(null);
  const mutationRef = useRef(false);
  const mounted = useRef(true);
  const tokenRef = useRef(session.accessToken);
  tokenRef.current = session.accessToken;
  useEffect(() => { mounted.current = true; return () => { mounted.current = false; requestRef.current?.abort(); }; }, []);
  async function load(before, append, filter) {
    requestRef.current?.abort();
    const controller = new AbortController();
    requestRef.current = controller;
    setLoading(true);
    setError('');
    try {
      const data = await getNotifications(tokenRef.current, { cursor: before, unread: filter }, controller.signal);
      if (controller.signal.aborted) return;
      setRows(old => append ? [...old, ...data.notifications.filter(row => !old.some(x => x.id === row.id))] : data.notifications);
      setCursor(data.hasNext ? data.nextCursor : null);
    } catch (e) {
      if (!controller.signal.aborted) setError(e.message || '알림을 불러오지 못했습니다.');
    } finally { if (!controller.signal.aborted) setLoading(false); }
  }
  useEffect(() => {
    setRows([]);
    setCursor(null);
    void load(null, false, unread);
    return () => requestRef.current?.abort();
  }, [unread, revision]);

  async function mark(item, open) {
    if (mutationRef.current) return;
    mutationRef.current = true;
    setBusy(true);
    setError('');
    try {
      if (!item.readAt) await markNotificationRead(tokenRef.current, item.id);
      if (!mounted.current) return;
      setRows(old => unread ? old.filter(x => x.id !== item.id) : old.map(x => x.id === item.id ? { ...x, readAt: x.readAt || new Date().toISOString() } : x));
      changed();
      if (open) navigate('/posts/' + item.postId);
    } catch (e) { if (mounted.current) setError(e.message || '읽음 처리에 실패했습니다.'); }
    finally { mutationRef.current = false; if (mounted.current) setBusy(false); }
  }
  async function readAll() {
    if (mutationRef.current) return;
    mutationRef.current = true;
    setBusy(true);
    setError('');
    try {
      await markAllNotificationsRead(tokenRef.current);
      if (!mounted.current) return;
      changed();
      setRevision(x => x + 1);
    } catch (e) { if (mounted.current) setError(e.message || '읽음 처리에 실패했습니다.'); }
    finally { mutationRef.current = false; if (mounted.current) setBusy(false); }
  }

  async function remove(item) {
    if (mutationRef.current || loading) return;
    if (!item && !window.confirm('모든 알림을 삭제하시겠습니까? 삭제한 알림은 복원할 수 없습니다.')) return;
    mutationRef.current = true;
    setBusy(true);
    setError('');
    try {
      if (item) await deleteNotification(tokenRef.current, item.id);
      else await deleteAllNotifications(tokenRef.current);
      if (!mounted.current) return;
      changed();
      if (item) {
        setRows(old => old.filter(x => x.id !== item.id));
      } else {
        setRows([]);
        setCursor(null);
      }
      setRevision(x => x + 1);
    } catch (e) { if (mounted.current) setError(e.message || '알림 삭제에 실패했습니다.'); }
    finally { mutationRef.current = false; if (mounted.current) setBusy(false); }
  }

  return <section className="view notification-page">
    <div className="notification-heading"><div><p className="eyebrow">MY VEYRO</p><h1>알림함</h1><p>관심 팀·선수·기자의 새로운 소식</p></div>
      <div className="notification-heading-actions">
      <button type="button" disabled={busy || loading} onClick={readAll}>모두 읽음</button>
      <button type="button" className="notification-delete" disabled={busy || loading} onClick={() => remove(null)}>전체 삭제</button>
      </div></div>
    <div className="notification-filters" aria-label="알림 필터">
      <button type="button" aria-pressed={!unread} disabled={busy} onClick={() => setUnread(false)}>전체</button>
      <button type="button" aria-pressed={unread} disabled={busy} onClick={() => setUnread(true)}>읽지 않음</button>
      <button type="button" disabled={busy || loading} onClick={() => setRevision(x => x + 1)}>새로고침</button>
    </div>
    {error && <div role="alert" className="empty error">{error}</div>}
    <div className="notification-list">
      {rows.map(item => <article key={item.id} className={'notification-item' + (!item.readAt ? ' unread' : '')}>
        <button type="button" className="notification-open" disabled={busy} onClick={() => mark(item, true)}>
          <span className="notification-type-icon" aria-hidden="true">{icons[item.notificationType] || '•'}</span>
          <span className="notification-copy"><strong>{item.reasons?.length > 1 ? '새로운 소식' : (labels[item.notificationType] || '새 소식')}{!item.readAt && <i aria-label="읽지 않음"/>}</strong>
          <span>{item.message}</span>
          {Array.isArray(item.reasons) && item.reasons.length > 0 && <span className="notification-reasons">
            {item.reasons.map(reason => <span className="notification-reason" key={reason.type + ':' + reason.sourceId}>{labels[reason.type] || '소식'} · {reason.label}</span>)}
          </span>}
          <time dateTime={item.createdAt}>{formatDate(item.createdAt)}</time></span>
        </button>
        <div className="notification-item-actions">
        {!item.readAt && <button type="button" className="notification-read" disabled={busy || loading} onClick={() => mark(item, false)}>읽음</button>}
        <button type="button" className="notification-delete notification-read" aria-label="이 알림 삭제" disabled={busy || loading} onClick={() => remove(item)}>삭제</button>
        </div>
      </article>)}
    </div>
    {loading && <p role="status" className="notification-status">알림을 불러오는 중...</p>}
    {!loading && !error && rows.length === 0 && <div className="empty">{unread ? '읽지 않은 알림이 없습니다.' : '아직 받은 알림이 없습니다.'}</div>}
    {cursor != null && <button type="button" className="notification-more" disabled={loading || busy} onClick={() => load(cursor, true, unread)}>더 보기</button>}
  </section>;
}
