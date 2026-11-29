import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { getNotificationUnreadCount } from '../api/client';
import './NotificationInbox.css';

export default function NotificationBell({ session }) {
  const location = useLocation();
  const [state, setState] = useState({ memberId: null, count: 0 });
  const memberId = session?.memberId;
  const token = session?.accessToken;
  useEffect(() => {
    if (!memberId || !token) return;
    let active = true;
    let controller;
    const refresh = async () => {
      if (document.visibilityState === 'hidden') return;
      controller?.abort();
      const request = new AbortController();
      controller = request;
      try {
        const result = await getNotificationUnreadCount(token, request.signal);
        if (active && !request.signal.aborted) setState({ memberId, count: Math.max(0, Number(result.count) || 0) });
      } catch { /* keep last known count for this account */ }
    };
    void refresh();
    const timer = setInterval(refresh, 60000);
    window.addEventListener('veyro:notifications-changed', refresh);
    window.addEventListener('focus', refresh);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      active = false;
      controller?.abort();
      clearInterval(timer);
      window.removeEventListener('veyro:notifications-changed', refresh);
      window.removeEventListener('focus', refresh);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [memberId, token, location.pathname]);
  const count = memberId && state.memberId === memberId ? state.count : 0;
  return <Link className="notification-bell" to="/notifications" aria-label={count ? '알림, 읽지 않은 알림 ' + count + '개' : '알림함'}>
    <svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4"/></svg>
    {count > 0 && <span className="notification-count">{count > 99 ? '99+' : count}</span>}
  </Link>;
}
