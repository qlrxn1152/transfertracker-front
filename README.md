<div align="center">

# VEYRO Web

**해외 축구 뉴스, 이적, 경기 및 리그 정보를 제공하는 웹 서비스**

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Vite](https://img.shields.io/badge/Vite-7-646CFF?logo=vite&logoColor=white)

[서비스 바로가기](https://transfertracker-web.vercel.app) · [백엔드 저장소](https://github.com/qlrxn1152/transfertracker-back-v1)

</div>

## 주요 화면

| 화면 | 경로 | 기능 |
| --- | --- | --- |
| 홈 | / | 축구 정보 진입점 |
| 이적 | /transfers | 선수 이적 소식 조회 |
| 뉴스 | /posts | 해외 축구 게시물 및 상세 조회 |
| 경기 | /fixtures | 경기 목록 및 상세 화면 |
| 리그 | /leagues | 리그 정보 |
| 팀 | /teams | 팀 목록 및 상세 조회 |
| 선수 | /players | 선수 목록 및 상세 다이얼로그 |
| 알림 | /notifications | 회원별 알림함 |
| 계정 | /account | 회원 정보와 관심 대상 관리 |

## 기술 스택

| 영역 | 기술 |
| --- | --- |
| UI | React 19, CSS |
| Routing | React Router 7 |
| Build | Vite 7 |
| Notification / Analytics | Firebase, Vercel Analytics |
| Deployment | Vercel |
| Additional build target | Apps in Toss web framework |

## API 및 인증 구조

Spring Boot 백엔드와 REST API로 통신합니다. 일반 웹 로그인과 인증 API는 Vercel same-origin rewrite를 사용합니다.

```mermaid
flowchart LR
    B[Browser / React] --> V[Vercel]
    V -->|Auth rewrites| A[Spring Boot API]
    B -->|Data requests| A
    A --> D[(MySQL)]
```

- 웹 인증 상태는 authSession 모듈을 통해 관리하고 새로고침 후 세션 복구를 수행합니다.
- 탭 간 인증 상태 동기화와 로그아웃 처리를 지원합니다.
- 레거시 플랫폼의 bearer 인증 흐름과 웹 Refresh 세션을 구분합니다.
- 일부 팀 목록 요청 실패 시 성공한 응답을 활용하여 화면을 구성합니다.
- URL 쿼리 파라미터로 선수 상세 다이얼로그 상태를 관리합니다.

[백엔드 인증 설계](https://github.com/qlrxn1152/transfertracker-back-v1/blob/main/docs/auth-refresh-session.md)

## 프로젝트 구조

```text
src/
├── api/           # API 통신 및 인증 세션
├── components/    # 공통 레이아웃, 다이얼로그, 푸시 관리
├── pages/         # 경기, 팀, 선수, 뉴스, 이적, 계정 등
├── firebase/      # Firebase 관련 연동
└── App.jsx        # 라우팅 및 공통 상태
```

## 로컬 실행

Node.js 및 npm이 필요합니다. 백엔드 실행 방법은 백엔드 저장소의 로컬 가이드를 참고하세요.

```bash
git clone https://github.com/qlrxn1152/transfertracker-front.git
cd transfertracker-front
npm install
cp .env.example .env
npm run dev
```

VITE_API_BASE_URL을 비워두면 로컬 Vite 프록시를 통해 localhost:8080 백엔드에 연결합니다. 실제 API 서버를 연결할 때는 해당 주소를 설정합니다.

```bash
npm run test:auth
npm run build
```

인증 테스트 실행 및 빌드 명령입니다. Firebase 및 카카오 OAuth 실제 동작은 해당 서비스 설정에 따라 달라집니다.

## 배포

Vercel의 SPA rewrite와 인증 API 프록시 설정은 vercel.json에서 관리합니다. 운영 API 주소 및 인증 Origin 설정은 백엔드와 일치해야 합니다. Apps in Toss용 별도 빌드 스크립트가 있으며 실제 출시 상태를 의미하지 않습니다.
