import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Link } from 'react-router-dom';

function openClientTool(name) {
  window.dispatchEvent(new Event(name));
}

export default function AppMenu({ session, onLogout, open, onOpenChange }) {
  const dialogRef = useRef(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);

  const close = () => {
    if (dialogRef.current?.open) dialogRef.current.close();
    onOpenChange(false);
  };

  return (
    <>
      <button
        className={`app-menu-trigger ${open ? 'active' : ''}`}
        type="button"
        aria-haspopup="dialog"
        aria-label="더보기 메뉴"
        aria-expanded={open}
        aria-controls="veyro-app-menu"
        onClick={() => onOpenChange(!open)}
      >
        <span className="app-nav-icon" aria-hidden="true">☰</span>
        <span>더보기</span>
      </button>

      {createPortal(
        <dialog ref={dialogRef} className="app-menu app-menu-dialog" id="veyro-app-menu"
          aria-labelledby="veyro-menu-title"
          onCancel={event => { event.preventDefault(); close(); }}
          onClose={() => { if (!dialogRef.current?.open) close(); }}
          onClick={event => { if (event.target === event.currentTarget) {
            const rect = event.currentTarget.getBoundingClientRect();
            if (event.clientX < rect.left || event.clientX > rect.right ||
                event.clientY < rect.top || event.clientY > rect.bottom) close();
          } }}>
          <div className="app-menu-head">
            <div><p className="eyebrow">VEYRO MENU</p><h2 id="veyro-menu-title">더보기</h2></div>
            <button type="button" aria-label="더보기 메뉴 닫기" onClick={close}>×</button>
          </div>

          <section>
            <p className="app-menu-label">축구 탐색</p>
            <nav className="app-menu-shortcuts" aria-label="전체 축구 메뉴">
              <Link to="/" onClick={close}><b>⌂</b><span>홈</span></Link>
              <Link to="/posts" onClick={close}><b>↔</b><span>이적 소식</span></Link>
              <Link to="/transfers" onClick={close}><b>✓</b><span>공식 이적 기록</span></Link>
              <Link to="/fixtures" onClick={close}><b>♜</b><span>경기</span></Link>
              <Link to="/leagues" onClick={close}><b>▦</b><span>리그</span></Link>
              <Link to="/teams" onClick={close}><b>◇</b><span>팀</span></Link>
              <Link to="/players" onClick={close}><b>♙</b><span>선수</span></Link>
              <Link to={session ? "/account#favorite-teams" : "/login"} onClick={close}><b>☆</b><span>관심</span></Link>
              <Link to={session ? "/account" : "/login"} onClick={close}><b>◎</b><span>MY</span></Link>
              <Link to="/notifications" onClick={close}><b>♢</b><span>알림함</span></Link>
            </nav>
          </section>

          {session && (
            <section className="app-menu-section">
              <p className="app-menu-label">내 관심</p>
              <div className="app-menu-shortcuts">
                <Link to="/account#favorite-teams" onClick={close}><b>♥</b><span>관심 팀</span></Link>
                <Link to="/account#favorite-players" onClick={close}><b>★</b><span>관심 선수</span></Link>
                <Link to="/account#followed-journalists" onClick={close}><b>◎</b><span>팔로우 기자</span></Link>
              </div>
            </section>
          )}

          <section className="app-menu-section">
            <p className="app-menu-label">내 VEYRO</p>
            {session ? (
              <>
                <Link className="app-menu-row" to="/account" onClick={close}><span>♥</span><b>내 관심 전체 보기</b><i>›</i></Link>
                <button className="app-menu-row" type="button" onClick={() => { close(); onLogout(); }}><span>↪</span><b>로그아웃</b><i>›</i></button>
              </>
            ) : (
              <>
                <Link className="app-menu-row" to="/login" onClick={close}><span>↪</span><b>로그인하고 관심 목록 보기</b><i>›</i></Link>
                <Link className="app-menu-row" to="/signup" onClick={close}><span>＋</span><b>회원가입</b><i>›</i></Link>
              </>
            )}
          </section>

          <section className="app-menu-section">
            <p className="app-menu-label">환경</p>
            <button className="app-menu-row" type="button" onClick={() => { close(); openClientTool('veyro:open-preferences'); }}><span>◉</span><b>보기 설정</b><i>›</i></button>
            <button className="app-menu-row" type="button" onClick={() => { close(); openClientTool('veyro:open-shortcuts'); }}><span>⌨</span><b>키보드 단축키</b><i>›</i></button>
          </section>
        </dialog>, document.body
      )}
    </>
  );
}
