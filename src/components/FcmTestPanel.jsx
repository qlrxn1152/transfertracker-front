import { useEffect, useState } from 'react';
import { registerFcmToken, syncPosts } from '../api/client';
import { requestFcmToken } from '../firebase/messaging';
import { trackAnalyticsEvent } from '../firebase/analytics';

const FCM_GRANTED_AT_KEY = 'transfertracker.fcm-permission-granted-at';
const FCM_TOKEN_KEY = 'transfertracker.fcm-test-token';
const FCM_TOKEN_ISSUED_AT_KEY = 'transfertracker.fcm-token-issued-at';

function registrationKey(memberId) {
  return `transfertracker.fcm-registered-for.${memberId}`;
}

function notificationPermission() {
  return typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
}

function formatGrantedAt(value) {
  if (!value) return '기록 없음';

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return '기록 없음';

  return new Intl.DateTimeFormat('ko-KR', {
    year: 'numeric',
    month: 'long',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    timeZone: 'Asia/Seoul'
  }).format(date);
}

/** 로그인한 사용자가 현재 브라우저의 FCM 수신을 확인하는 테스트 패널입니다. */
export default function FcmTestPanel({ accessToken, memberId, isAdmin = false, favoriteTeams = [] }) {
  const [token, setToken] = useState(() => localStorage.getItem(FCM_TOKEN_KEY) || '');
  const [permission, setPermission] = useState(notificationPermission);
  const [grantedAt, setGrantedAt] = useState(() => localStorage.getItem(FCM_GRANTED_AT_KEY));
  const [tokenIssuedAt, setTokenIssuedAt] = useState(() => localStorage.getItem(FCM_TOKEN_ISSUED_AT_KEY));
  const [status, setStatus] = useState('알림 권한 상태를 확인하는 중입니다.');
  const [issuing, setIssuing] = useState(false);
  const [registering, setRegistering] = useState(false);
  const [syncingOrnstein, setSyncingOrnstein] = useState(false);


  async function saveToken(value) {
    if (!accessToken || !memberId || !value) return;

    const key = registrationKey(memberId);
    if (localStorage.getItem(key) === value) return;

    setRegistering(true);
    try {
      await registerFcmToken(accessToken, value);
      trackAnalyticsEvent('push_device_registered');
      localStorage.setItem(key, value);
      setStatus('이 기기의 푸시 수신이 계정에 연결됐습니다. 관심 팀의 새 소식이 등록되면 알림이 옵니다.');
    } catch (error) {
      setStatus(`푸시 수신 등록 실패: ${error.message}`);
    } finally {
      setRegistering(false);
    }
  }

  useEffect(() => {
    saveToken(token);
  // 저장된 토큰을 로그인 회원에게 한 번만 연결한다.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [accessToken, memberId, token]);

  useEffect(() => {
    const currentPermission = notificationPermission();
    setPermission(currentPermission);

    if (currentPermission === 'granted') {
      setStatus(`이 브라우저의 알림 권한은 이미 허용되어 있습니다. 최초 허용: ${formatGrantedAt(grantedAt)}`);
    } else if (currentPermission === 'denied') {
      setStatus('브라우저에서 알림 권한을 차단했습니다. 사이트 설정에서 알림을 허용해 주세요.');
    } else if (currentPermission === 'unsupported') {
      setStatus('현재 브라우저에서는 웹 푸시 알림을 지원하지 않습니다.');
    } else {
      setStatus('아직 알림 권한을 허용하지 않았습니다.');
    }
  }, [grantedAt]);

  async function handleRegister() {
    setIssuing(true);
    trackAnalyticsEvent('push_permission_requested');
    try {
      const beforePermission = notificationPermission();
      const value = await requestFcmToken();
      const afterPermission = notificationPermission();

      if (afterPermission === 'granted' && beforePermission !== 'granted') {
        trackAnalyticsEvent('push_permission_granted');
        const now = new Date().toISOString();
        localStorage.setItem(FCM_GRANTED_AT_KEY, now);
        setGrantedAt(now);
      }

      const issuedAt = new Date().toISOString();
      localStorage.setItem(FCM_TOKEN_KEY, value);
      localStorage.setItem(FCM_TOKEN_ISSUED_AT_KEY, issuedAt);

      setPermission(afterPermission);
      setToken(value);
      setTokenIssuedAt(issuedAt);
      await saveToken(value);
    } catch (error) {
      setStatus(`실패: ${error.message}`);
    } finally {
      setIssuing(false);
    }
  }

  async function handleOrnsteinSync() {
    if (!accessToken) return;

    setSyncingOrnstein(true);
    try {
      await syncPosts(accessToken, 'DAVID_ORNSTEIN');
      setStatus('온스테인 게시물 동기화 요청이 완료되었습니다.');
    } catch (error) {
      setStatus(`온스테인 게시물 동기화 실패: ${error.message}`);
    } finally {
      setSyncingOrnstein(false);
    }
  }

  return (
    <section className="fcm-test-panel" aria-label="FCM 테스트">
      <div>
        <p className="eyebrow">PUSH TEST</p>
        <h2>웹 푸시 수신 확인</h2>
        <p>이 브라우저를 계정에 연결합니다. 관심 팀의 새 소식이 등록되면 푸시 알림을 받습니다.</p>
      </div>
      <div className={`fcm-permission-state ${permission}`}>
        <span>{permission === 'granted' ? '알림 권한 허용됨' : permission === 'denied' ? '알림 권한 차단됨' : '알림 권한 요청 전'}</span>
        {permission === 'granted' && <time>최초 허용: {formatGrantedAt(grantedAt)}</time>}
        {token && <time>수신 준비: {formatGrantedAt(tokenIssuedAt)}</time>}
      </div>
      {!token && (
        <button
          type="button"
          className="account-primary"
          onClick={handleRegister}
          disabled={issuing || permission === 'denied' || permission === 'unsupported'}
        >
          {issuing ? '수신 준비 중...' : permission === 'granted' ? '푸시 수신 준비' : '알림 허용 및 수신 준비'}
        </button>
      )}
      <p role="status">{status}</p>
      {token && (
        <div className="fcm-test-actions">
          <span className="fcm-linked-state">{registering ? '계정에 연결 중...' : '이 기기의 푸시 수신 준비가 완료됐습니다.'}</span>
        </div>
      )}
      {isAdmin && (
        <div className="fcm-admin-test">
          {import.meta.env.DEV && (
            <div className="fcm-admin-test">
              <div>
                <strong>로컬 관리자 데이터 보정</strong>
                <p>온스테인 기자의 최신 게시물을 동기화합니다. X API를 한 번 호출합니다.</p>
              </div>
              <div className="fcm-admin-test-actions">
                <button type="button" className="account-primary" onClick={handleOrnsteinSync} disabled={syncingOrnstein}>
                  {syncingOrnstein ? '온스테인 게시물 동기화 중...' : '온스테인 게시물 동기화'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
