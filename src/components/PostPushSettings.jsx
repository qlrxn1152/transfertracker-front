import { useEffect, useState } from 'react';
import { registerFcmToken } from '../api/client';
import { requestFcmToken } from '../firebase/messaging';
import { trackAnalyticsEvent } from '../firebase/analytics';

const FCM_GRANTED_AT_KEY = 'transfertracker.fcm-permission-granted-at';
const FCM_TOKEN_KEY = 'transfertracker.fcm-test-token';
const FCM_TOKEN_ISSUED_AT_KEY = 'transfertracker.fcm-token-issued-at';

function registrationKey(memberId) {
  return `transfertracker.fcm-registered-for.${memberId}`;
}

function permission() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

function formatDate(value) {
  if (!value) return '기록 없음';
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '기록 없음';
  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric', month: 'long', day: 'numeric', hour: '2-digit', minute: '2-digit', timeZone: 'Asia/Seoul'
  }).format(date);
}

export default function PostPushSettings({ session }) {
  const [currentPermission, setCurrentPermission] = useState(permission);
  const [grantedAt, setGrantedAt] = useState(() => localStorage.getItem(FCM_GRANTED_AT_KEY));
  const [status, setStatus] = useState('관심 팀·선수·기자의 새 게시물을 이 기기에서 받아볼 수 있습니다.');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    const value = permission();
    setCurrentPermission(value);
    if (value === 'granted') {
      setStatus(`알림 권한이 허용되어 있습니다. 최초 허용: ${formatDate(grantedAt)}`);
    } else if (value === 'denied') {
      setStatus('브라우저 설정에서 이 사이트의 알림을 허용한 뒤 다시 시도해 주세요.');
    }
  }, [grantedAt]);

  async function enablePush() {
    if (!session?.accessToken || !session?.memberId) return;
    setLoading(true);
    trackAnalyticsEvent('push_permission_requested');
    try {
      const before = permission();
      const token = await requestFcmToken();
      const now = new Date().toISOString();
      if (before !== 'granted') {
        localStorage.setItem(FCM_GRANTED_AT_KEY, now);
        setGrantedAt(now);
        trackAnalyticsEvent('push_permission_granted');
      }
      localStorage.setItem(FCM_TOKEN_KEY, token);
      localStorage.setItem(FCM_TOKEN_ISSUED_AT_KEY, now);
      await registerFcmToken(session.accessToken, token);
      localStorage.setItem(registrationKey(session.memberId), token);
      setCurrentPermission(permission());
      setStatus('이 기기의 푸시 수신이 연결됐습니다. 새 관련 게시물이 등록되면 바로 알려드릴게요.');
      trackAnalyticsEvent('push_device_registered');
    } catch (error) {
      setCurrentPermission(permission());
      setStatus(`알림 연결 실패: ${error.message}`);
    } finally {
      setLoading(false);
    }
  }

  const alreadyEnabled = currentPermission === 'granted';
  const permissionLabel = alreadyEnabled ? '권한 허용됨' : currentPermission === 'denied' ? '권한 차단됨' : currentPermission === 'unsupported' ? '지원하지 않는 브라우저' : '알림 설정 전';
  const showStatus = loading || currentPermission === 'denied' || status.startsWith('알림 연결 실패:') || status.startsWith('이 기기의 푸시 수신이');
  return (
    <section className="post-push-settings push-card" aria-labelledby="post-push-heading">
      <div className="push-card-main">
        <div className="push-card-icon" aria-hidden="true">
          <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round">
            <path d="M18 8a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9M10 21h4" />
          </svg>
        </div>
        <div className="push-card-copy">
          <div className="push-card-heading">
            <h2 id="post-push-heading">새 소식 알림</h2>
            <span className={`push-card-state ${currentPermission}`}><span aria-hidden="true" />{permissionLabel}</span>
          </div>
          <p>관심 있는 축구 소식을 놓치지 마세요.</p>
          <div className="push-card-topics" aria-label="알림 대상">
            <span>관심 팀</span><span>관심 선수</span><span>팔로우 기자</span>
          </div>
        </div>
        <div className="push-card-action">
          <button className={`account-primary push-card-button ${alreadyEnabled ? 'is-enabled' : ''}`} type="button" disabled={loading || alreadyEnabled} onClick={enablePush}>
            {alreadyEnabled && <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m5 12 4 4L19 6" /></svg>}
            {loading ? '연결 중...' : alreadyEnabled ? '알림 허용됨' : '알림 허용하기'}
          </button>
          {alreadyEnabled && grantedAt && <time dateTime={grantedAt}>최초 허용 · {formatDate(grantedAt)}</time>}
        </div>
      </div>
      {showStatus && <p className="post-push-status push-card-feedback" role="status">{status}</p>}
    </section>
  );
}
