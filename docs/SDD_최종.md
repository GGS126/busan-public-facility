# 설계서(SDD) – 부산 공공시설 이용조건 비교·판정 서비스

| 항목 | 내용 |
|---|---|
| 프로젝트명 | 부산 공공시설 이용조건 비교·판정 서비스 |
| 분반 / 팀 | 소프트웨어공학 02분반 / 5팀 |
| 작성자 | D 배승환 (아키텍처·서비스 로직), 화면 설계: C 김승일 |
| 버전 | 최종 (v1.2) |
| 기준 코드 | 기능 통합 `527e045`, 최종 문서 통합 `415bed8` 기준으로 11/30 API 예시 재검증 |
| 참조 문서 | 최종 프로젝트 계획서, 최종 요구사항명세서(SRS) (UC-001~008, UI-01~06, AC-001~017), 테스트 결과서 |
| 대상 시설 | 테니스장 4곳(해운대수목원·삼락생태공원·구덕운동장·화명생태공원), 축구장 4곳(해운대수목원·삼락생태공원·화명생태공원·화명생태공원 야간) |

## 개정 이력

| 버전 | 날짜 | 내용 |
|---|---|---|
| v0.1 | 2026-11-05(최초 Git 등록) | 중간 설계 원본을 저장소에 등록. 문서 작성일과 Git 등록일은 구분 |
| v1.0 | 2026-11-29 | 최종본: 구현 결과 반영(아래 표), 4장 상세 설계(UML), 5장 화면 설계(김승일 화면 상세 설계 반영) 추가 |
| v1.1 | 2026-11-30 | 최종 통합본 대조, API 응답의 results 구조·필수 출처·전체 안내 내용 동기화 |
| v1.2 | 2026-11-30 | 초기 원본 대조: 최신 성능·Edge 결과, AI 판정 보류, 데이터 이용조건·로그 한계와 화면·담당 참조 정리 |

v0.1 설계에서 구현 과정에 바뀐 내용은 다음과 같다. 본문에서 **[변경]**은 v0.1에서 바뀐 내용, **[미구현]**은 설계했지만 구현하지 않은 내용이다.

| 항목 | v0.1 설계 | 최종 구현 | 변경 이유 |
|---|---|---|---|
| 프론트 언어 | React + TypeScript | React + JavaScript(JSX), Vite | 팀원 숙련도, 일정 |
| LLM | 미정(구조화 출력 지원 상용 LLM) | Google Gemini (`gemini_extractor.py`) | 무료 한도, JSON 스키마 출력 지원 |
| 규정 저장 | SQLite 또는 PostgreSQL | SQLite 한 가지 (`database/schema.sql`) | 시설 8곳 규모에 충분 |
| 데이터 출처 | 공공데이터 파일(DATA-01~05) 적재 | 부산시 통합예약 등 공식 안내를 팀이 옮겨 적은 규정 JSON | 공공데이터에 요금·감면·환불 세부 규정이 없음 (2.7절) |
| 체크리스트 API(API-07) | 별도 `POST /api/checklist` | `POST /api/compare` 응답의 `checklist`·`checklist_review_items`에 포함 | 비교와 같은 조건·규정을 쓰므로 호출 1번으로 줄임 |
| 결과 설명 API(API-04) | `POST /api/explain` (후순위) | 미구현 | FR-013 후순위, 핵심 흐름 우선 |
| 취소·환불 | 비교표의 환불 조건 문구만 | `conditions.cancellation` 입력 시 예상 환불액 계산(`refund.py`) | 사용자 취소 환불액을 직접 알려 달라는 요구 |
| 감면 입력 | `discount_types` 목록 | `discounts`(유형·대상 인원·대표자 여부) 추가 | 인원별 감면 계산 |
| 정기 휴장 | 언급 없음 | 요금 계산 전에 휴장일 판정 | 휴장일에 요금이 나오는 오류 방지 |
| 시간 선택 | 시작·종료 시각 | 고정 회차(`fixed_slot`) / 자유 선택(`flexible`) 두 방식 | 시설마다 예약 단위가 다름 |
| 개인정보 처리 | LLM 전송 전 민감정보 제거 | 민감정보가 있으면 LLM을 호출하지 않고 안내 | 제거 후 전송해도 남은 문장에 정보가 섞일 수 있음 |
| 로깅(COMP-13) | 별도 컴포넌트 | Python `logging`으로 각 모듈에서 기록, 요청 본문·키는 기록 안 함 | 규모상 별도 모듈 불필요 |
| 배포 | Docker, 무료 호스팅(프론트·백엔드 분리) | Docker 이미지 하나(빌드한 화면 + 백엔드) → Render (#36) | 한 주소에서 HTTPS·API 함께 제공 |
| CI | GitHub Actions + pytest | Windows·Ubuntu 백엔드, 프론트 테스트·린트·빌드, 컨테이너 검사 (#35, #36) | — |

## 1. 개요

### 1.1 목적

본 문서는 SRS의 기능 요구사항(FR-001~014)과 비기능 요구사항(NFR-001~011), AI 요구사항(AI-REQ-001~006)을 만족하는 시스템 구조와 컴포넌트별 책임·인터페이스, 상세 설계를 정의한다. 최종본은 실제 구현(`develop` `527e045`)을 기준으로 작성했으며, 구현과 다른 v0.1 설계는 개정 이력과 본문에 표시했다.

### 1.2 범위

1~3장은 아키텍처와 컴포넌트, 4장은 DB·클래스·시퀀스·활동·상태 다이어그램, 5장은 화면을 다룬다.

설계 대상은 부산 공공 테니스장 4곳과 축구장 4곳의 요금·감면·예약·취소·환불 규정 비교다. 직접 예약·결제, 실시간 잔여석 확인, 관리자 웹 UI, AI 규정 자동 추출, 회원 인증은 범위에서 제외한다. 결과 설명 기능(FR-013)은 후순위로 두어 구현하지 않았다.

### 1.3 용어

| 용어 | 정의 |
|---|---|
| 검색 조건 | 종목·지역·날짜·시간·인원·감면·취소 정보를 담은 구조화된 입력(JSON). 직접 입력과 LLM 추출 결과가 같은 형식을 쓴다 |
| 규정 데이터 | 공식 자료를 근거로 팀이 정리·검수한 요금·감면·예약·환불·휴장 규칙. 출처 URL과 확인일을 함께 저장한다 |
| 규정 기간 | 같은 시설의 규정이 적용되는 기간(`rule_sets`). 동절기·하반기처럼 기간마다 요금이 다를 수 있다 |
| 규칙 엔진 | 규정 데이터와 검색 조건으로 예상요금을 계산하는 결정적(deterministic) 모듈. LLM·DB·현재 시각을 사용하지 않는다 |
| 확인 필요 (`needs_review`) | 근거가 불명확하거나 규정이 충돌해 계산하지 않은 상태. 사유 코드와 출처를 함께 돌려준다 |
| 이용 불가 (`not_eligible`) | 휴장일, 운영시간 밖, 회차·시간 길이 불일치처럼 그 조건으로 이용할 수 없는 상태 |
| 예상요금 | 규정 기준 추정 금액. 실제 결제 금액과 다를 수 있다 |
| 감면 환급 / 취소 환불 | 감면 환급은 선결제 후 증빙으로 돌려받는 감면액, 취소 환불은 사용자가 예약을 취소할 때 돌려받는 금액. 서로 다른 항목으로 계산·표시한다 |
| 고정 회차 / 자유 선택 | 정해진 회차(예: 18:00~20:00) 중에서 고르는 방식 / 허용 범위 안에서 시작·종료 시각을 고르는 방식 |
| COMP / API / IF | 컴포넌트 식별자 / 외부 인터페이스 식별자 / 내부 인터페이스 식별자. SRS 추적표의 ‘설계 요소’ 열에 사용한다 |

## 2. 아키텍처 설계

시스템은 3계층 구조(화면 – 애플리케이션 – 데이터)에 외부 LLM 어댑터와 오프라인 규정 적재 파이프라인을 더한 구조다. LLM은 자연어 입력을 검색 조건으로 바꾸는 일만 맡고, 요금·감면·환불 판정은 규정 데이터를 읽는 규칙 엔진이 수행한다.

### 2.1 설계 원칙

| 원칙 | 설계 의도 | 실제 구현 |
|---|---|---|
| 이해와 계산의 분리 | LLM은 입력 이해만, 금액은 규칙 엔진만 (최종 계획서 1절의 AI 역할 분리 원칙) | Gemini는 `/api/query/parse`에서만 호출한다. `engine.py`는 LLM·DB·현재 시각을 import하지 않는 순수 함수다. |
| 규정은 코드가 아닌 데이터 | 시설별 규칙을 DB에 두고 엔진은 규칙 유형만 해석 (NFR-010) | 요금·감면·환불·휴장·시간 규칙은 `database/*.json` → `load.py` → SQLite. 엔진은 규칙 유형만 해석한다. |
| LLM 없이도 핵심 흐름 동작 | 직접 입력 → 검색 → 비교 경로에 LLM 없음 (NFR-003) | 비교 경로에 LLM 호출이 없다. `GEMINI_API_KEY`가 없어도 서버가 동작한다. |
| 모든 결과에 근거 | 계산 항목마다 출처 URL·확인일 (FR-011) | `FeeItem`·`ReviewItem`·`CancelRefund`마다 `source_id`가 있고, 응답 `sources`에는 사용한 출처만 담는다. |
| 추정하지 않음 | 규칙이 없거나 충돌하면 ‘확인 필요’ (FR-005~007) | 규칙이 없거나 충돌하거나 금액이 불확실하면 `needs_review`와 사유 코드를 반환하고 금액은 `null`로 둔다. 0원으로 바꾸거나 임의로 반올림하지 않는다. |

### 2.2 아키텍처 스타일

| 계층 | 역할 | 포함 컴포넌트 |
|---|---|---|
| 표현 계층 | 조건 입력·확인, 후보 목록, 요금·환불·증빙·출처 표시 | COMP-01 |
| 애플리케이션 계층 | 요청 처리, 조건 해석·검증, 검색, 요금 계산, 비교, 취소 환불, 체크리스트 | COMP-02~08 (COMP-09 미구현) |
| 데이터 계층 | 시설·규정·출처 저장과 조회 | COMP-10 |
| 외부 연계 | Gemini API 호출, 실패 처리 | COMP-11 |
| 오프라인 파이프라인 | 규정 JSON을 검증 후 SQLite로 적재 | COMP-12 |
| 공통 | 개인정보 없는 로그 기록 | COMP-13 |

계층형을 고른 이유는 세 가지다. 계층이 팀 역할(C 화면, D 서비스 로직, B 데이터)과 대응해 병렬 개발이 쉽고, 규칙 엔진을 화면·DB와 분리해 단위 테스트할 수 있으며, LLM을 어댑터 뒤에 두어 모델을 바꿔도 다른 컴포넌트가 바뀌지 않는다. 실제로 LLM 후보가 Gemini로 정해졌을 때 바뀐 코드는 COMP-11과 설정값뿐이었다.

### 2.3 아키텍처 다이어그램

```mermaid
flowchart LR
  subgraph Offline["오프라인 적재 (COMP-12)"]
    JSON[["시설별 규정 JSON<br/>공식 자료 기반"]]
    LOAD["build_db.py · load.py<br/>audit_checks.py"]
  end
  JSON --> LOAD
  subgraph Client["브라우저"]
    UI["COMP-01 웹 UI<br/>React + Vite"]
  end

  subgraph Server["백엔드 (FastAPI · Docker)"]
    API["COMP-02 API 컨트롤러<br/>main.py"]
    VAL["COMP-04 조건 검증<br/>Pydantic models.py"]
    subgraph AI["AI 처리 (선택 경로)"]
      QP["COMP-03 질의 해석<br/>query_parser.py"]
      GX["COMP-11 LLM 어댑터<br/>gemini_extractor.py"]
    end
    SEARCH["COMP-05 시설 검색<br/>facility_catalog.py"]
    CMP["COMP-07·08<br/>비교·체크리스트<br/>compare.py"]
    ENG["COMP-06 요금 규칙 엔진<br/>engine.py (순수 함수)"]
    REF["취소 환불<br/>refund.py"]
    REPO["COMP-10 규정 저장소<br/>repository.py<br/>(시작 시 메모리 적재)"]
  end

  DB[("SQLite<br/>facilities.sqlite3")]
  HOL[["holidays_kr.json<br/>공휴일 달력"]]
  GEM(["Google Gemini API"])

  UI -- "REST/JSON (HTTPS)" --> API
  LOAD -- "적재" --> DB
  API --> VAL
  API --> QP --> GX -- "API 키는 서버 환경변수" --> GEM
  API --> SEARCH --> DB
  API --> CMP --> ENG
  CMP --> REF
  CMP --> REPO
  REPO --> DB
  REPO --> HOL
```

그림 1. 시스템 아키텍처 · 3계층 + 외부 LLM + 오프라인 적재

브라우저는 백엔드만 호출하고 Gemini 키는 서버에만 있다(NFR-005). 규정은 서버 시작 시 `repository.py`가 SQLite에서 읽어 `FacilityRules` 객체로 메모리에 올리며, 비교 요청은 DB나 LLM을 호출하지 않는다(NFR-001). DB를 다시 만들면 서버를 재시작해야 반영된다. 검색은 `facility_catalog.py`가 DB 파일 버전 기준 캐시로 조회한다. 배포 시에는 빌드한 화면과 백엔드를 Docker 이미지 하나로 묶어 Render에서 HTTPS로 제공한다.

### 2.4 주요 처리 흐름

1. 직접 입력이면 `GET /api/facilities/options`로 선택지를 받아 조건을 고른다. 자연어 입력(예: “다음 주 토요일 오후 2시~4시 삼락 테니스, 다자녀 2명”)이면 `POST /api/query/parse`가 개인정보를 확인한 뒤 Gemini로 조건을 추출하고, 사용자가 화면에서 확인·수정한다.
2. `POST /api/facilities/search`가 종목·지역으로 후보를 찾고, 이용일의 휴장 여부와 시간 규정으로 `time_check`(eligible / unknown / not_eligible)를 붙여 가능한 시설부터 정렬한다.
3. 사용자가 시설과 회차·시간을 고르면 `GET /api/facilities/{id}?date=`로 상세와 시간 선택지를 받는다.
4. `POST /api/compare`가 시설마다 규정 기간 확인 → 정기 휴장 판정 → 요금 계산 → (선택) 취소 환불 → 증빙 체크리스트 → 출처 수집 순서로 처리한다.
5. 화면은 금액, 확인 필요 사유, 예약·취소 조건, 증빙, 출처·확인일, 공식 예약 링크를 보여 준다.
6. Gemini가 실패하거나 시간을 넘기거나 호출 제한에 걸리면 `llm_failed`를 반환하고, 화면은 입력을 유지한 채 직접 입력으로 전환한다.

### 2.5 기술 스택

| 구분 | 사용 기술 (버전) | 선정 이유 |
|---|---|---|
| 프론트엔드 | React 19.3.1, JavaScript(JSX), Vite 8.3.6, ESLint 10.14.0 / Node.js 24 | 비교표·폼 중심 UI, 자료 많음. TypeScript는 일정상 제외 [변경] |
| 백엔드 | Python 3.13, FastAPI 0.162.0, Pydantic 2.14.3, Uvicorn 0.54.0 | Pydantic으로 검색 조건 JSON 검증 |
| DB | SQLite (`database/schema.sql`, 테이블 12개·뷰 2개, `database/facilities.sqlite3`) | 시설 8곳 규모에 충분, 파일 하나로 공유 |
| LLM | Google Gemini (기본 모델 `gemini-3.5-flash-lite`, `GEMINI_MODEL`로 변경 가능) | JSON 스키마 출력, 무료 한도. 타임아웃, 재시도 1회, 동시 4건·분당 15건 제한 |
| 테스트 | pytest 9.2.0(백엔드·DB), `node:test`(프론트) | 규칙 엔진·API·DB 규정을 자동 검증 |
| 협업·CI | GitHub, GitHub Actions | PR마다 Windows·Ubuntu 백엔드, 프론트 테스트·린트·빌드, 컨테이너 검사 |
| 배포 | Docker, Render (무료, HTTPS) | 비용 0원, HTTPS 기본 제공(NFR-005) |

버전은 `backend/requirements.txt`, `frontend/package-lock.json`, `.github/workflows/ci.yml` 기준이다.

### 2.6 품질 속성(NFR) 대응

| NFR | 설계 결정 | 구현 근거 | 담당 컴포넌트 |
|---|---|---|---|
| NFR-001 응답 시간 | 비교 경로에 LLM 호출을 넣지 않음, 규정 메모리 캐시 | 11/30 로컬 Chrome·Edge와 공개 Chrome 1440px·360px 각각 30/30회가 3초 이내. 공개 1440px P95 207.9ms(예열·순차 조건) | COMP-06, 07, 10 |
| NFR-002 계산 정확도 | 규칙 엔진을 순수 함수로, 정답 사례를 테스트로 고정 | `engine.py` 순수 함수, 공식 정답 사례 35건(요금 26, 환불 9) 테스트 (`database/*test_cases.json`) | COMP-06 |
| NFR-003 오류 복구 | LLM 실패 시 직접 입력 전환, 입력 값 유지 | `parse_with_options`: 요청 마감 시간, 형식 오류·5xx 1회 재시도, 실패 시 `llm_failed`. 화면은 상세·비교 실패 시 재시도 제공 | COMP-01, 03, 11 |
| NFR-004 개인정보 | 민감정보를 LLM에 보내지 않고 저장하지 않음 | `query_parser.SENSITIVE_PATTERN`(주민번호·전화·이메일)이 맞으면 Gemini 호출 안 함 [변경]. 감면은 유형·대상 인원·대표자 해당 여부만 받으며 증빙 번호 등 식별정보는 받지 않음. 검증 오류 응답에 입력값을 다시 담지 않음 | COMP-03, 13 |
| NFR-005 보안 | 브라우저는 백엔드만 호출, 키는 서버 환경변수 | `GEMINI_API_KEY`는 Render 환경변수, 프론트는 `/api/*`만 호출, HTTPS. 환경파일·DB·서버 소스 경로는 외부 접근 시 404 | COMP-02, 11 |
| NFR-006 이용조건 | 출처·이용조건 확인 및 미확인 상태 관리 | `sources.checked_on`·`verification_level` 저장. 이용허락범위 미확인 항목은 DB에 비워 두고, API 응답 `sources[].license`에 ‘이용허락범위 미확인’으로 채워 반환. 화면에는 표시하지 않음(출처 링크·확인일만 표시) | COMP-10, 12 |
| NFR-007 참고용 고지 | 결과 화면 공통 고지 | 결과 영역에 “본 서비스는 참고용 정보를 제공합니다” 고지와 공식 예약 링크 표시 (`FeeResult.jsx`) | COMP-01 |
| NFR-008 브라우저 호환성 | 반응형 UI, 최신 Chrome·Edge·360px 모바일 | 반응형 CSS(1100/850/480px 구간). 11/30 Chrome·Edge 직접 비교·복구와 Chrome 360px 흐름 통과. 실제 모바일 브라우저·기기는 미검증 | COMP-01 |
| NFR-009 사용성 | 조건 입력 → 후보 조회 → 비교 확인 3단계 | 직접/AI 입력 → 검색 → 시설·시간 선택 → 결과 흐름 (5장) | COMP-01 |
| NFR-010 유지보수성 | 규정 변경은 데이터 수정 → 재적재 | 기존 스키마로 표현 가능한 시설·규정은 JSON 추가 → `build_db.py` → 서버 재시작. 새 규칙 유형은 별도 코드 변경이 필요할 수 있음 | COMP-06, 12 |
| NFR-011 로그 | 개인식별정보 없이 기록 | 실패 유형·상태 코드·시도 횟수만 기록. 요청 문장·키가 섞일 수 있는 예외 메시지는 기록 안 함 | COMP-13 |

### 2.7 데이터 출처와 흐름

[변경] v0.1은 공공데이터 파일(공공체육시설 현황 SHP, 공공시설개방정보 등, DATA-01~05)을 적재하는 안이었다. 이 자료에는 시설별 요금 회차·조명료·감면 증빙·환불률 같은 세부 규정이 없어, 최종 구현에서는 공식 예약·안내 페이지의 규정을 팀이 직접 옮겨 적은 규정 JSON을 데이터 원본으로 삼았다. 서비스 실행 중에는 외부 사이트를 호출하지 않으므로 공식 사이트가 멈춰도 동작한다.

| 데이터 | 내용 | 반영 방식 | 사용 컴포넌트 |
|---|---|---|---|
| 공식 예약·안내 페이지 (부산광역시 통합예약 reserve.busan.go.kr, 낙동강관리본부 이용안내 등) | 시설별 요금·회차·조명료·감면·증빙·예약·취소·환불·휴장 규정 | 팀이 확인일과 함께 시설·규정 기간별 JSON(`database/*.json`)으로 기록 → `build_db.py`로 적재. 출처 8건 | COMP-12 → 10 → 05~07 |
| 감면 근거 법령 (국가법령정보센터, 보건복지부 안내) | 감면 대상·증빙서류의 추가 근거 | 해당 출처의 비고에 URL·확인일 기록 | COMP-10, 08 |
| 공휴일 달력 (`backend/data/holidays_kr.json`) | 이용일의 공휴일·명절 여부 | 서버 시작 시 읽음. 달력 범위 밖 날짜는 ‘확인 필요’ | COMP-06, 07 |
| 공식 정답 사례 (`database/*test_cases.json`) | 공식 요금표·환불 규정으로 만든 입력·기대값 | 테스트 정답으로만 사용 (NFR-002, AC-006) | COMP-06 테스트 |

모든 규정 기간에는 출처 ID·URL·확인일·검증 수준(`verification_level`, 예: `user_transcribed_official`)을 함께 저장한다. 이 중 출처 URL과 확인일이 결과 화면의 출처 표시(FR-011)로 이어지며, 검증 수준은 적재 검사에만 쓴다. 출처의 이용허락범위(라이선스)는 아직 확인하지 못한 항목이 있어 임의로 확정하지 않고 DB에 비워 두며, API 응답의 `sources[].license`에만 ‘이용허락범위 미확인’으로 채워 반환한다. 현재 화면에는 이용허락범위를 표시하지 않는다. 출처 8건 모두 이용허락범위가 미확인이므로, 초기 설계의 라이선스 필수 확인·빈 값 거부 목표를 완료한 것으로 보지 않는다. 미확인 상태 관리 구현과 이용조건 확인 완료를 구분해 테스트 결과서에서 부분 통과로 기록한다.

## 3. 컴포넌트 설계

시스템은 13개 컴포넌트로 나뉘며(COMP-09는 미구현), 화면은 외부 API 5종(API-01~03, 05, 06)만 호출한다. 요금 계산(COMP-06)은 LLM 관련 컴포넌트(COMP-03, 11)에 의존하지 않는다.

### 3.1 컴포넌트 목록

담당 표기: A 김규성, B 왕연호, C 김승일, D 배승환. 주요 구현·연동 책임을 나타내며 공동 리뷰와 통합 작업은 별도다. 자연어 파서·Gemini 어댑터의 Git 변경 이력과 최종 역할에 맞춰 AI 담당을 A로 정리했다.

| ID | 컴포넌트 | 책임 | 실제 모듈 | 관련 요구사항 | 담당 |
|---|---|---|---|---|---|
| COMP-01 | 웹 UI | 조건 입력·확인·수정, 후보 목록, 시설 상세·시간 선택, 요금·환불·증빙·출처 표시, 참고용 고지 (SRS UI-01~06) | `frontend/src/App.jsx`, `components/`(SearchForm, NaturalLanguageInput, FacilityList, FeeResult), `api/compare.js` | FR-001, 003, 004, 009~012 / NFR-007~009 | C |
| COMP-02 | API 컨트롤러 | 요청 라우팅, 요청 형식 검사, 오류 응답 형식 통일 | `backend/app/main.py` | 전체 / NFR-005 | D |
| COMP-03 | 질의 해석 모듈 | 개인정보 차단, 추출값 정규화, 누락 항목 질문 생성 | `backend/app/query_parser.py` | FR-002 / NFR-004 | A |
| COMP-04 | 조건 검증기 | 직접 입력·LLM 추출 조건을 같은 규칙으로 검증(필수값, 날짜·시간 순서, 감면 인원, 취소일) | `backend/app/models.py`(`Conditions`, `RequestConditions`) + `main.check_against_options` | FR-001, 002 | D |
| COMP-05 | 시설 검색 서비스 | 종목·지역으로 후보 선정, 휴장·시간 가능 여부 표시, 시설 상세·시간 선택지 | `main.search_facilities`, `facility_catalog.py`, `detail.py` | FR-003, 004 | D |
| COMP-06 | 요금 규칙 엔진 | 기본요금·필수/선택 조명료·감면 계산, 결제 방식별 합산, ‘확인 필요’ 판정 | `backend/app/engine.py` | FR-005~007 / NFR-002 | D |
| COMP-07 | 비교 서비스 | 휴장 판정, 예약·취소·환불 조건 정리, 사용자 취소 예상 환불액, 출처 묶기 | `backend/app/compare.py`, `refund.py` [변경: 환불 계산 추가] | FR-008, 009, 011 | D |
| COMP-08 | 체크리스트 생성기 | 감면 증빙서류, 신청 기한·절차, 보호자 안내, 미확인 증빙 표시 | `compare.py` 안에서 생성 [변경: API-06에 통합] | FR-010, 012 | D (C 보조) |
| COMP-09 | 결과 설명 모듈 | 계산 결과와 근거만으로 쉽게 설명 | [미구현] 후순위 | FR-013 | — |
| COMP-10 | 시설·규정 저장소 | 시설·규정·출처 조회, 이용일 기준 유효 규정 선택, 메모리 캐시 | `backend/app/repository.py`, `database/query_api.py` | FR-003~008, 011 / NFR-006 | B, D |
| COMP-11 | LLM 어댑터 | Gemini API 호출(JSON 스키마), 타임아웃·재시도·호출 제한, 실패 코드 반환 | `backend/app/gemini_extractor.py` + `main.parse_with_options` | NFR-003, 005 | A, D(연동) |
| COMP-12 | 데이터 적재 도구 | 규정 JSON 검사(필수 항목, 기간 겹침, 출처·확인일) 후 SQLite 적재, 감사 검사 | `database/build_db.py`, `load.py`, `audit_checks.py` | FR-014 / NFR-006, 010 | B |
| COMP-13 | 로깅 | 요청 접근·서버 오류·LLM 실패 진단 기록, 요청 본문·키 미기록. LLM 성공 전용 기록은 미구현 | Python `logging` (각 모듈) [변경] | NFR-011 | A |

### 3.2 컴포넌트 다이어그램

```mermaid
flowchart LR
  UI["COMP-01<br/>웹 UI"]
  API["COMP-02<br/>API 컨트롤러"]
  subgraph AI["AI 처리 (선택 경로)"]
    QP["COMP-03<br/>질의 해석"]
    LLM["COMP-11<br/>LLM 어댑터"]
  end
  VAL["COMP-04<br/>조건 검증"]
  SEARCH["COMP-05<br/>시설 검색·상세"]
  CMP["COMP-07<br/>비교 서비스<br/>(취소 환불 포함)"]
  ENG["COMP-06<br/>요금 규칙 엔진"]
  CHK["COMP-08<br/>체크리스트"]
  REPO["COMP-10<br/>시설·규정 저장소"]
  LOAD["COMP-12<br/>데이터 적재 도구"]
  LOG["COMP-13<br/>로깅"]
  EXP["COMP-09 결과 설명<br/>[미구현]"]
  GEM(["Gemini API"])

  UI -- "API-01·02·03·05·06" --> API
  LOAD --> REPO
  API --> QP
  QP -- "IF-07" --> LLM --> GEM
  QP -- "IF-01" --> VAL
  API -- "IF-01" --> VAL
  API -- "IF-02" --> SEARCH
  API -- "IF-04" --> CMP
  CMP -- "IF-03" --> ENG
  CMP -- "IF-05" --> CHK
  SEARCH -- "IF-06" --> REPO
  CMP -- "IF-06" --> REPO
  API -.-> LOG
  LLM -.-> LOG
```

그림 2. 컴포넌트 다이어그램 · COMP-01~13

질의 해석(COMP-03)의 결과는 조건 검증(COMP-04)을 거쳐야만 검색·비교로 들어간다. AI 처리 영역이 동작하지 않아도 직접 입력 → 검색 → 비교 경로는 그대로 동작한다. 체크리스트(COMP-08)는 별도 API 없이 비교 서비스 안에서 호출된다.

### 3.3 인터페이스 명세

**외부 인터페이스 (화면 ↔ 백엔드, REST/JSON)**

| ID | 메서드·경로 | 입력 | 출력 | 처리 컴포넌트 | 유스케이스 | 상태 |
|---|---|---|---|---|---|---|
| API-01 | `POST /api/query/parse` | `{query}` (500자 이내) | `status`(ok / need_more / llm_failed), `conditions`, `missing_fields`, `questions`, `message` | COMP-03, 04, 11 | UC-002 | 구현 |
| API-02 | `POST /api/facilities/search` | `{conditions}` (종목, 지역, 날짜, 시간) | `results[]`(시설, `time_options`, `time_check`, `closure`), `alternatives` | COMP-04, 05, 10 | UC-003 | 구현 |
| API-03 | `GET /api/facilities/{id}?date=` | 시설 ID, 이용일 | 주소·연락처·운영시간·휴장 안내·예약 URL·`time_options`·출처 | COMP-05, 10 | UC-003, UC-007 | 구현 |
| API-04 | `POST /api/explain` | — | — | COMP-09 | — (FR-013) | 미구현 |
| API-05 | `GET /api/options`, `GET /api/facilities/options` | 없음 | 종목·지역·감면 유형 선택지 | COMP-10 | UC-001 | 구현 |
| API-06 | `POST /api/compare` | `{facility_ids[], conditions}` (+ `discounts`, `optional_lighting_minutes`, `cancellation`) | 시설별 `fee`, `terms`, `checklist`, `checklist_review_items`, `sources`, `cancel_refund` | COMP-04, 06, 07, 08, 10 | UC-004, 005, 006 | 구현 |
| API-07 | (API-06에 통합) | — | API-06의 `checklist` 필드 | COMP-08 | UC-006 | 변경 |
| — | `GET /api/health` | 없음 | 서버 상태 (배포 상태 확인용) | COMP-02 | — | 구현 |

공통 오류 형식은 `{"error": {"code", "message", "fields"?}}`이다. 400 `validation_error`(항목별 `field`·`code`·`message`), 404 `facility_not_found`·`not_found`, 405 `method_not_allowed`(Allow 헤더 유지), 503 `facility_catalog_unavailable`, 500 `internal_error`(상세·입력값 숨김)를 쓴다.

UC-004와 UC-005는 같은 API-06을 쓴다. 시설 ID가 1개면 요금 상세(UC-004), 여러 개면 비교(UC-005)로 표시한다. UC-006 체크리스트도 같은 응답에 담긴다. UC-008(규정 데이터 관리)은 웹 API가 아니라 적재 도구(COMP-12)의 명령어로 실행한다.

**내부 인터페이스 (컴포넌트 간)**

| ID | 제공 → 사용 | 연산 (실제 함수) | 설명 |
|---|---|---|---|
| IF-01 | COMP-04 → 02, 03 | `RequestConditions` 검증, `check_against_options(conditions, options)` | 형식·필수값·시간 순서·지난 날짜·감면 인원·취소일 검사, 선택지 밖 값 거부. 실패 시 항목별 오류 |
| IF-02 | COMP-05 → 02 | `search_facilities(request)` → `facility_catalog.read_catalog`, `query_api.search_time_data` | 조건에 맞는 시설과 이용일의 휴장·시간 가능 여부 |
| IF-03 | COMP-06 → 07 | `engine.calculate(rules, conditions)` → `FeeResult` | 항목별 금액, 결제 방식별 합계, 상태, 사용 규칙·출처 ID |
| IF-04 | COMP-07 → 02 | `compare.compare_facility(rules, conditions)` → `CompareResult` | 요금 결과 + 예약·취소·환불 조건 + 체크리스트 + 출처 (+ 취소 환불) |
| IF-05 | COMP-08 → 07 | `compare_facility` 내부의 체크리스트 생성 [변경] | 증빙·신청 기한·보호자 안내, 미확인 증빙은 `checklist_review_items` |
| IF-06 | COMP-10 → 05~08 | `repository.load_sqlite_rule_data(path)` → `RuleData`, `FacilityRules.terms_on(day)`·`source_on(day)`, 규칙별 `in_effect(day)` | 시작 시 규정 메모리 적재, 이용일에 유효한 규정과 출처 선택 |
| IF-07 | COMP-11 → 03 | `GeminiExtractor(api_key, sport_codes=, discount_codes=, districts=, model=)`로 인스턴스 생성 후 `__call__(query, today, deadline=)` 호출 → JSON 또는 `GeminiHTTPError`·`GeminiResponseError` | 타임아웃·형식 오류를 예외로 반환, 컨트롤러가 재시도·`llm_failed` 처리 |
| IF-08 | COMP-07 내부 | `refund.estimate_cancel_refund(rules, conditions, cancellation, fee)` → `CancelRefund` [추가] | 취소 사유·며칠 전에 맞는 환불 규정으로 예상 환불액 또는 ‘확인 필요’ |

### 3.4 핵심 데이터 형식

검색 조건은 직접 입력과 LLM 추출이 같은 형식을 쓰며, `source`로 입력 경로만 구분한다. 아래는 실제 SQLite API로 재검증한 요청과 전체 응답이다(해운대수목원 테니스장, 평일 20~22시, 4명 중 2명 다자녀 감면, 이용 4일 전 사용자 취소). API는 시설 한 곳을 요청해도 results 배열로 반환하며, 취소 환불의 출처는 cancel_refund.source_id에 담는다.

```json
{
  "facility_ids": ["busan_haeundae_arboretum_tennis"],
  "conditions": {
    "sport": "tennis", "districts": ["해운대구"],
    "date": "2026-12-09", "start_time": "20:00", "end_time": "22:00",
    "headcount": 4,
    "discounts": [{"type": "multi_child", "count": 2}],
    "cancellation": {"reason": "user_cancel", "cancel_date": "2026-12-05"},
    "source": "direct"
  }
}
```

```json
{
  "results": [
    {
      "facility_id": "busan_haeundae_arboretum_tennis",
      "facility_name": "해운대수목원 테니스장",
      "fee": {
        "status": "calculated",
        "items": [
          {"type": "base", "amount": 8000, "rule_id": "haeundae_tennis_2026h2_slot8_weekday", "source_id": "busan_reserve_619_2026h2"},
          {"type": "lighting", "amount": 20000, "rule_id": "haeundae_tennis_2026h2_slot8_lighting", "source_id": "busan_reserve_619_2026h2", "payment": "prepay"},
          {"type": "discount", "amount": -2000, "rule_id": "haeundae_tennis_2026h2_multi_child", "source_id": "busan_reserve_619_2026h2", "method": "prepay_refund"}
        ],
        "total": 26000,
        "payment_due": 28000,
        "online_prepay": 28000,
        "onsite_payment": 0,
        "payment_unverified": 0,
        "expected_refund": 2000,
        "net_cost_after_refund": 26000,
        "review_items": []
      },
      "terms": {
        "booking_open": "이용일 14일 전부터 1일 전까지 온라인 신청",
        "cancel_deadline": "이용일 3일 전까지 온라인 취소",
        "refund": "3일 전까지 취소 100%, 2일 전 취소 90%, 1일 전 취소 80%, 당일 취소 0%",
        "refund_notes": [
          "3일 전까지 취소 100%: 이용일 3일 전까지 온라인 취소",
          "2일 전 취소 90%: 반환신청서 제출; 다음 달 환급",
          "1일 전 취소 80%: 반환신청서 제출; 다음 달 환급",
          "당일 취소 0%: 일반 당일 취소 환급 불가",
          "천재지변·부산시 행사 등으로 이용할 수 없는 경우 100%: 천재지변 등 불가항력 또는 부산시 행사·시설 관리 운영상 사용 불가; 이용 전 반환신청서, 사용 중 우천은 안내소 방문"
        ],
        "source_id": "busan_reserve_619_2026h2"
      },
      "checklist": [
        "부산 가족사랑카드(모바일 동백전 앱 포함) 또는 주민등록등본. 등본 제출 시 본인 신분증 지참. / 다자녀인 동일 가족은 증빙자료 1부 제출 가능.",
        "감면 신청 기한: 경기장 이용시간 전 이메일 제출 / 신청 절차: 이용시간 전 감면 반환신청서를 작성하여 이메일 winnst70@korea.kr로 제출(팩스 불가). 신청서에 감면 대상 이용자 이름을 모두 기재하고 대상자별 증빙자료를 첨부."
      ],
      "checklist_review_items": [],
      "sources": [
        {"source_id": "busan_reserve_619_2026h2", "url": "https://reserve.busan.go.kr/rent/view?resveGroupSn=531&progrmSn=619", "checked_at": "2026-11-06", "license": "이용허락범위 미확인"}
      ],
      "cancel_refund": {
        "status": "needs_review",
        "reason": "user_cancel",
        "days_before": 4,
        "rate_percent": 100,
        "refund_amount": null,
        "cost_after_refund": null,
        "note": "3일 전까지 취소 100%: 이용일 3일 전까지 온라인 취소",
        "source_id": "busan_reserve_619_2026h2",
        "review_items": [
          {"code": "amount_unverified", "target": "refund", "reason": "감면을 받는 예약을 취소할 때의 결제·반환 기준이 확인되지 않았습니다.", "source_id": "busan_reserve_619_2026h2"}
        ]
      }
    }
  ]
}
```

`payment_due`는 최초 납부액, `expected_refund`는 선결제 후 증빙으로 돌려받는 감면 환급액, `total`과 `net_cost_after_refund`는 환급 후 실질 부담액이다. 결제 방식별로 `online_prepay`(온라인 선결제), `onsite_payment`(현장 결제), `payment_unverified`(결제 방식 미확인)를 나눈다. 이 예에서 취소 환불률(100%)은 확인되지만, 감면 예약을 취소할 때의 반환 기준이 공식 자료에 없어 금액은 계산하지 않고 `needs_review`로 둔다(2.1 ‘추정하지 않음’).

### 3.5 규칙 엔진 처리 규칙

1. 유효 규정 선택: 이용일이 적용 기간 안에 있는 규정만 사용한다. 같은 날 규정 기간이 2개 이상이면 ‘확인 필요’(`rule_conflict`)로 둔다.
2. 정기 휴장 판정 [추가]: 요금 계산 전에 연중 고정일·지정일·명절 휴장을 확인하고, 휴장일이면 요금·환불을 계산하지 않고 이용 불가(`facility_closed`)로 둔다. 명절 휴장 여부를 확정할 수 없으면 계산 결과를 ‘확인 필요’로 낮춘다.
3. 시간 확인 [추가]: 고정 회차 방식은 회차와 정확히 맞아야 하고, 자유 선택 방식은 허용 시작 시각·최대 시간·시간 단위를 지켜야 한다. 맞지 않으면 이용 불가와 가능한 회차·시간을 돌려준다.
4. 기본요금: 회차·시간 단위별 요금을 요일 유형(평일 / 주말·공휴일)에 따라 합산한다. 단위 미만 처리 방식(올림 / 비례)은 규정 데이터에 둔다. (FR-005)
5. 조명료: 필수 조명은 조명 시간대와 겹치는 회차에 가산하고, 선택 조명은 사용자가 입력한 분만큼 계산한다. 결제 방식(선결제 / 현장 / 미확인)을 항목마다 기록한다. (FR-006)
6. 감면: 감면 규칙의 적용 범위(기본요금만 / 조명료 포함), 대상 인원 비율, 중복 여부를 규정 데이터로 판단한다. 근거가 없으면 그 항목만 ‘확인 필요’로 둔다. (FR-007)
7. 감면 방식 구분: 현장 감면과 ‘선결제 후 증빙 환급’을 구분해 최초 납부액과 환급액을 따로 표시한다. (최종 계획서 1절의 요금 비교 범위)
8. 끝전 처리 [추가]: 감면·환불액에 원 미만이 생기는데 규정에 끝전 처리 기준이 없으면 임의로 반올림하지 않고 ‘확인 필요’로 둔다.
9. 공휴일 불명 [추가]: 공휴일 달력이 이용일을 포함하지 않으면 공휴일인 경우와 아닌 경우를 모두 계산해, 금액이 같을 때만 확정한다.
10. 확인 필요: 필요한 규칙이 없거나 충돌하면 그 항목은 계산하지 않고, 합계 대신 계산된 항목과 ‘확인 필요’ 항목을 나눠 보여 준다.
11. 근거 기록: 계산 금액 항목에는 규칙 ID·출처 ID를, 확인 필요 사유에는 코드·대상·사유·출처 ID를 남긴다. 확인 필요 사유 모델에는 별도 규칙 ID 필드가 없다. (FR-011)

취소 환불은 요금 계산 결과를 받아 별도로 판정한다(4.6절). 사용자 취소이고, 요금이 확정되었고, 온라인 선결제만 있고, 감면이 없고, 환불액이 원 단위로 떨어질 때만 금액을 확정한다. 우천·불가항력은 환불률과 신청 방법만 안내하고 금액은 시설 확인이 필요하다고 표시한다.

### 3.6 예외 처리

| 상황 | 처리 | 화면 표시 | 유스케이스 |
|---|---|---|---|
| LLM 타임아웃·오류·호출 제한 | API-01이 `llm_failed` 반환, 형식 오류·5xx는 1회 재시도. 다른 기능은 그대로 동작 | 오류 안내와 입력 문장 유지, 사용자가 버튼을 눌러 직접 입력으로 전환 | UC-002 |
| 필수 조건 누락·모호 | `need_more` + 누락 항목·질문 | 빠진 항목 강조, 질문 표시 | UC-002 |
| 입력에 개인정보(주민번호·전화·이메일) | LLM을 호출하지 않고 `llm_failed` + 안내 [변경] | “개인정보는 입력하지 마세요” 안내 | UC-002 |
| 잘못된 값(지난 날짜, 시작 ≥ 종료, 필수값 누락) | 400 `validation_error`, 누락 항목은 한 번에 반환 | 해당 입력칸 오류 메시지 | UC-001, UC-002 |
| 선택지에 없는 종목·감면 코드 | 400 `validation_error`, `fields[].code=invalid_option` | 오류 메시지 | UC-001 |
| 감면 인원 오류(전체 인원 초과, 대표자 중복 등) | 400 `validation_error`, `fields[].code=invalid_discount` | 해당 입력칸 오류 | UC-004 |
| 취소 입력 오류(취소일 없음, 이용일 이후, 지난 날짜) | 400 `validation_error`, `fields[].code=invalid_cancellation` | 해당 입력칸 오류 | UC-004 |
| 잘못된 JSON·본문 없음 | 400, `field: body` | 오류 메시지 | 전체 |
| 등록되지 않은 시설 | 404 `facility_not_found` | 오류 메시지 | UC-003~005 |
| 서버 내부 오류 | 500 `internal_error`, 상세·입력값 숨김, 로그 기록 | 오류 메시지, 재시도 | 전체 |
| 조건에 맞는 시설 없음 | 빈 목록 + 대안 | 결과 없음 안내, 이전 결과 초기화 | UC-003 |
| 규정 DB 없음 | 서버 시작 중단 + 생성 방법 안내 | — (운영자) | — |
| 규정 없음·충돌·기간 밖 | 해당 항목만 `needs_review`, 다른 항목은 계산 | ‘확인 필요’ + 사유 + 공식 출처 링크 | UC-004, UC-005 |
| 공휴일 여부 불명 | 두 경우를 계산해 같을 때만 확정 | ‘확인 필요’ + 사유 | UC-004 |
| 정기 휴장일 | `not_eligible` `facility_closed`, 요금·환불 계산 안 함 | 휴장 안내 | UC-003~005 |
| 회차·시간 불일치 | `not_eligible`, 가능한 회차·시간 안내 | 시간 다시 선택 | UC-003, UC-004 |
| 증빙서류 미확인 | `checklist_review_items`에 확인 필요 + 출처. 빈 목록을 ‘서류 불필요’로 보이지 않음 | 공식 안내 확인 링크 | UC-006 |
| 끝전 처리 기준 미확인 | `needs_review`, 임의 반올림 안 함 | ‘확인 필요’ + 사유 | UC-004 |
| 결제 방식 미확인 금액 | 총액은 표시, 최초 납부액은 `null` | 결제 방식 미확인 안내 | UC-004 |
| 공식 예약 URL 없음 | 링크 미제공 | 운영기관 연락처 안내 | UC-007 |
| 규정 파일의 필수 항목·출처 누락, 기간 겹침 | 적재 거부, 임시 DB로 검사 후 교체하므로 기존 DB 유지 | 적재 도구가 오류 항목 출력(관리자) | UC-008 |

각 상황의 대표 테스트와 결과는 테스트 결과서 3절·4절, 요구사항 연결은 5절에 정리했다.

### 3.7 요구사항 – 컴포넌트 추적표

유스케이스는 SRS 5장의 UC-001~008, 화면은 SRS 6장의 UI-01~06을 기준으로 한다. NFR의 설계 대응은 2.6절에 정리한다. FR-013과 AI-REQ-006(결과 설명)은 구현하지 않았다.

| 요구사항 | 유스케이스 | 컴포넌트 | 인터페이스 | 화면 | 구현 |
|---|---|---|---|---|---|
| FR-001 이용 조건 입력 | UC-001 | COMP-01, 04 | API-05, IF-01 | UI-01 | ○ |
| FR-002 자연어 질의 파싱 | UC-002 | COMP-03, 04, 11 | API-01, IF-01, IF-07 | UI-01, UI-02 | ○ |
| FR-003 후보 시설 검색 | UC-003 | COMP-05, 10 | API-02, IF-02, IF-06 | UI-03 | ○ |
| FR-004 시설 공식 정보 조회 | UC-003 | COMP-05, 10 | API-03 | UI-04 | ○ |
| FR-005 기본요금 계산 | UC-004, UC-005 | COMP-06 | API-06, IF-03 | UI-05 | ○ |
| FR-006 조명료 계산 | UC-004, UC-005 | COMP-06 | API-06, IF-03 | UI-05 | ○ |
| FR-007 감면 규칙 적용 | UC-004, UC-005 | COMP-06 | API-06, IF-03 | UI-05 | ○ |
| FR-008 예약·취소 조건 비교 | UC-005 | COMP-07, 10 | API-06, IF-04, IF-06, IF-08 | UI-05 | ○ (취소 환불액 추가) |
| FR-009 비교 표시 | UC-005 | COMP-01, 07 | API-06 | UI-05 | ○ |
| FR-010 증빙 체크리스트 | UC-006 | COMP-08 | API-06, IF-05 | UI-06 | ○ (API-06에 통합) |
| FR-011 근거·기준일 표시 | UC-004, UC-005 | COMP-01, 07, 10 | API-03, API-06 | UI-05 | ○ |
| FR-012 공식 예약 페이지 이동 | UC-007 | COMP-01, 05 | API-03, API-06 | UI-04, UI-06 | ○ |
| FR-013 결과 설명 | — (후순위) | COMP-09 | API-04 | UI-05 | × |
| FR-014 시설 규정 데이터 관리 | UC-008 | COMP-10, 12 | 적재 명령(CLI) | — | ○ |
| AI-REQ-001 조건 추출 | UC-002 | COMP-03, 11 | API-01, IF-07 | UI-02 | ○ |
| AI-REQ-002 형식 검증·재질문 | UC-002 | COMP-03, 04 | IF-01 | UI-02 | ○ |
| AI-REQ-003 실패 처리 | UC-002 | COMP-01, 11 | API-01 | UI-01 | ○ |
| AI-REQ-004 안전/개인정보 | UC-002 | COMP-03 | API-01 | UI-01 | ○ |
| AI-REQ-005 계산 금지 | UC-004, UC-005 | COMP-06 (LLM 컴포넌트와 분리) | IF-03 | UI-05 | ○ |
| AI-REQ-006 근거 기반 설명 | — (후순위) | COMP-09 | API-04 | UI-05 | × |

### 3.8 유스케이스 실현 (컴포넌트 상호작용)

사용자 유스케이스 UC-001~007은 REST API를 조합해 처리하며, UC-008은 오프라인 적재 도구로 처리한다. UC-005가 포함(include)하는 UC-004는 같은 API-06 안에서 실행되고, 확장(extend) 유스케이스 중 UC-002는 별도 API(API-01)로 필요할 때만 호출된다. UC-006은 v0.1에서 별도 API(API-07)였으나 API-06 응답에 통합했다 [변경].

| 유스케이스 | 화면 (SRS 6장) | API | 참여 컴포넌트 |
|---|---|---|---|
| UC-001 이용 조건 입력 | UI-01 직접 입력 | API-05 (선택지 조회), API-02 (검색 시 조건 검증) | COMP-01, 02, 04 |
| UC-002 자연어 질의 파싱 (UC-001 확장) | UI-01 AI 입력 → UI-02 조건 확인·수정 | API-01 | COMP-01, 02, 03, 04, 11, 13 |
| UC-003 조건별 시설 검색 | UI-03 후보 목록 → UI-04 시설 상세·시간 선택 | API-02, API-03 | COMP-01, 02, 04, 05, 10 |
| UC-004 예상 이용요금 계산 | UI-05의 시설 1곳 결과 | API-06 (시설 1곳) | COMP-01, 02, 06, 07, 10 |
| UC-005 시설별 요금·규정 비교 (UC-004 포함) | UI-05 비교 결과 | API-06 (시설 여러 곳) | COMP-01, 02, 06, 07, 10 |
| UC-006 이용 전 준비사항 확인 (UC-005 확장) | UI-06 증빙·준비사항 | API-06의 `checklist` | COMP-01, 07, 08, 10 |
| UC-007 공식 예약 페이지 이동 | UI-04·UI-06의 공식 예약 링크(새 창) | API-03, API-06 | COMP-01, 05, 10 |
| UC-008 시설 규정 데이터 관리 (관리자) | 화면 없음: 규정 JSON 수정 → 적재 도구 실행 | 없음 (CLI) | COMP-12, 10, 13 |

UC-002와 UC-005의 상호작용은 4.3절과 4.4절의 시퀀스 다이어그램으로 나타낸다.

### 3.9 인수 기준과 설계 연계

SRS 9장 인수 기준 중 설계 결정으로 보장해야 하는 항목을 컴포넌트에 연결한다. 나머지 기준은 화면 동작 확인(Acceptance Test)으로 검증한다. 검증 결과는 테스트 결과서에 있다.

| 인수 기준 | 검증 대상 | 설계상 근거 | 검증 결과 |
|---|---|---|---|
| AC-003 조건 추출 일치율 | COMP-03, 11 | 출력 JSON 형식(3.4)으로 항목별 자동 비교 | 실호출 18/18(11/27), 고정 응답 재현 평가 18/18. 사전 정확도 목표치가 없어 인수 합격 판정은 보류 |
| AC-004 LLM 장애 시 계속 진행 | COMP-11, 01 | `llm_failed` 반환과 직접 입력 전환(3.6) | 실패·시간 초과·호출 제한 테스트 통과 |
| AC-006 요금 계산 일치 | COMP-06 | 순수 함수 규칙 엔진, 공식 요금표 기반 정답 사례(2.7) | 정답 사례 35건(요금 26, 환불 9) 모두 통과. 그중 확인 필요 9건도 금액을 추정하지 않음 |
| AC-007 ‘확인 필요’ 처리 | COMP-06, 07 | 규칙 엔진 처리 규칙 8~10(3.5), LLM은 금액 경로에 없음 | 규정 없음·충돌·기간 밖·끝전 테스트 통과 |
| AC-011 규정 변경 반영·적재 거부 | COMP-12, 10 | 규정은 데이터(2.1), 필수 항목·기간 겹침 검사(3.6) | DB 테스트 18개, DB 감사 41건 통과 |
| AC-012 응답 3초 | COMP-06, 07, 10 | 비교 경로 LLM 미포함, 규정 메모리 캐시(2.6) | 11/30 로컬 Chrome·Edge·공개 Chrome 1440px·360px 각각 30/30회 3초 이내. 예열·순차 조건이며 콜드 스타트·동시 부하 제외 |
| AC-013 민감정보 미저장 | COMP-03, 13 | 개인정보 감지 시 LLM 미호출, 로그에 요청 본문 미기록(2.6) | 개인정보 차단·안전 로그 테스트 통과 |
| AC-014 API 키 비노출 | COMP-02, 11 | 브라우저는 백엔드만 호출, 키는 서버 환경변수(2.6) | 배포본에서 환경파일·서버 경로 404 확인 |

## 4. 상세 설계 (UML)

<!-- landscape -->

### 4.1 데이터베이스 ER 다이어그램

```mermaid
erDiagram
  facilities ||--o{ rule_sets : "규정 기간"
  sources ||--o{ rule_sets : "근거"
  rule_sets ||--o{ pricing_rules : ""
  rule_sets ||--o| time_selection_policies : ""
  rule_sets ||--o{ facility_discounts : ""
  discount_categories ||--o{ facility_discounts : ""
  rule_sets ||--o{ refund_rules : ""
  rule_sets ||--o| reservation_rules : ""
  rule_sets ||--o{ closure_rules : ""
  rule_sets ||--o{ facility_options : ""
  option_categories ||--o{ facility_options : ""

  facilities {
      TEXT id PK
      TEXT name
      TEXT facility_type
      TEXT district
      TEXT booking_url
      TEXT open_time
      TEXT close_time
  }
  sources {
      TEXT id PK
      TEXT url
      TEXT title
      TEXT checked_on
      TEXT verification_level
      TEXT license
  }
  rule_sets {
      TEXT id PK
      TEXT facility_id FK
      TEXT source_id FK
      TEXT effective_from
      TEXT effective_to
  }
  pricing_rules {
      TEXT id PK
      TEXT selection_type
      INT slot_no
      TEXT start_time
      INT duration_minutes
      INT weekday_base_won
      INT weekend_holiday_base_won
      INT mandatory_light_won
  }
  time_selection_policies {
      TEXT rule_set_id PK
      TEXT selection_type
      TEXT available_start_time
      INT max_minutes
      INT step_minutes
  }
  facility_discounts {
      TEXT id PK
      TEXT category_id FK
      INT percent
      TEXT applies_to
      TEXT processing
      TEXT documents
      TEXT deadline
      INT guardian_max_count
  }
  discount_categories {
      TEXT id PK
      TEXT name
  }
  refund_rules {
      TEXT id PK
      TEXT reason
      INT days_before_min
      INT days_before_max
      INT rate_percent
      TEXT channel
  }
  reservation_rules {
      TEXT rule_set_id PK
      INT online_open_days_before
      INT normal_cancel_online_min_days_before
  }
  closure_rules {
      TEXT id PK
      TEXT closure_type
      TEXT closure_value
      TEXT note
  }
  facility_options {
      TEXT id PK
      TEXT option_id FK
      TEXT calculation_type
      TEXT application_type
      TEXT payment_type
      INT hour_price
  }
  option_categories {
      TEXT id PK
      TEXT name
  }
```

그림 3. 데이터베이스 ER 다이어그램 (테이블 12개, 주요 열만 표시)

모든 규칙은 시설이 아니라 규정 기간(`rule_sets`)에 붙는다. 이용일이 `effective_from~effective_to` 안에 있는 규정만 쓰며(동절기·하반기 요금 등), 규정 기간마다 출처가 하나씩 연결돼 결과의 출처 표시로 이어진다. 이 밖에 검색·감면 조회용 뷰 2개(`v_slot_prices`, `v_facility_discounts`)가 있다.

### 4.2 클래스 다이어그램 — 도메인 모델과 서비스

```mermaid
classDiagram
  direction LR
  class Conditions {
    sport: str
    districts: list~str~
    date: date
    start_time, end_time: str
    headcount: int?
    discount_types: list~str~
    discounts: list~DiscountSelection~
    optional_lighting_minutes: int
    cancellation: Cancellation?
    source: direct | llm
    +discount_selections()
  }
  class RequestConditions {
    +not_in_past()
    +cancel_not_in_past()
  }
  class DiscountSelection {
    type: str
    count: int
    holder: bool
  }
  class Cancellation {
    reason: user_cancel | rain_same_day | rain_unused | force_majeure_or_city_event
    cancel_date: date?
  }
  Conditions <|-- RequestConditions
  Conditions o-- DiscountSelection
  Conditions o-- Cancellation
```

그림 4. 클래스 다이어그램 (1) · 입력 조건

`Conditions`는 직접 입력과 LLM 추출이 함께 쓰는 검색 조건이고, `RequestConditions`는 API 요청에서만 지난 날짜·지난 취소일을 추가로 거부한다. 감면은 유형·대상 인원·대표자 여부(`DiscountSelection`), 취소는 사유·취소일(`Cancellation`)로 받는다.

```mermaid
classDiagram
  direction TB
  class repository_py {
    <<module COMP-10>>
    +load_sqlite_rule_data(path) RuleData
  }
  class FacilityRules {
    facility_id
    name
    +terms_on(day) Terms
    +source_on(day) str
  }
  class EffectivePeriod {
    effective_from
    effective_to
    +in_effect(day)
  }
  class FeeRule {
    type: base | lighting | optional_lighting
    amount, unit_minutes
    day_types, time_from, time_to
    payment
  }
  class DiscountRule {
    rate / fixed_amount
    applies_to: base | base_and_lighting
    method: onsite | prepay_refund
    stackable, rounding
    required_documents
    application_deadline
  }
  class RefundRule {
    reason
    rate_percent
    cancel_allowed
    confirmed
    +covers(days_before)
  }
  class TimePolicy {
    selection: fixed_slot | flexible
    slots, max_minutes
  }
  class ClosureRule {
    type: annual_date | exact_date | holiday_code
    value, note
  }
  class HolidayCalendar {
    +covers(day)
    +is_holiday(day)
  }
  class Source {
    source_id
    url
    checked_at
  }
  repository_py ..> FacilityRules : creates
  FacilityRules *-- FeeRule
  FacilityRules *-- DiscountRule
  FacilityRules *-- RefundRule
  FacilityRules *-- TimePolicy
  FacilityRules *-- ClosureRule
  FacilityRules *-- Source
  FacilityRules o-- HolidayCalendar
  FeeRule --|> EffectivePeriod
  DiscountRule --|> EffectivePeriod
  RefundRule --|> EffectivePeriod
  TimePolicy --|> EffectivePeriod
  ClosureRule --|> EffectivePeriod
```

그림 5. 클래스 다이어그램 (2) · 시설 규정 모델

```mermaid
classDiagram
  direction LR
  class compare_py {
    <<module COMP-07>>
    +compare_facility(rules, conditions) CompareResult
    -_closures_on()
  }
  class engine_py {
    <<module COMP-06, pure>>
    +calculate(rules, conditions) FeeResult
    -_check_time()
    -_base_items()
    -_lighting_items()
    -_discount_items()
  }
  class refund_py {
    <<module>>
    +estimate_cancel_refund(rules, conditions, cancellation, fee) CancelRefund
  }
  class CompareResult {
    facility_id
    facility_name
    checklist: list~str~
  }
  class FeeResult {
    status: calculated | needs_review | not_eligible
    total, payment_due
    online_prepay, onsite_payment, payment_unverified
    expected_refund, net_cost_after_refund
  }
  class FeeItem {
    type: base | lighting | discount
    amount
    rule_id
    source_id
    method?, payment?
  }
  class CancelRefund {
    status
    days_before
    rate_percent
    refund_amount
    cost_after_refund
    note, source_id
  }
  class ReviewItem {
    code
    target
    reason
    source_id
  }
  class Terms {
    booking_open
    cancel_deadline
    refund
  }
  compare_py ..> engine_py : calculate
  compare_py ..> refund_py : estimate_cancel_refund
  compare_py ..> CompareResult : creates
  CompareResult *-- FeeResult
  CompareResult *-- Terms
  CompareResult o-- CancelRefund
  CompareResult o-- ReviewItem : checklist_review_items
  FeeResult *-- FeeItem
  FeeResult o-- ReviewItem
  CancelRefund o-- ReviewItem
```

그림 6. 클래스 다이어그램 (3) · 비교 서비스와 결과

그림 5·6에서 모든 규칙 클래스는 `EffectivePeriod`를 상속해 `in_effect(이용일)`로 유효 규정을 고른다. `engine`은 `FacilityRules`와 `Conditions`만 받아 `FeeResult`를 돌려주는 순수 함수라 DB·LLM 없이 단위 테스트할 수 있다(NFR-002, AI-REQ-005). 감면 환급(`FeeResult.expected_refund`)과 취소 환불(`CancelRefund`)은 서로 다른 클래스로 나눠 화면에서 섞이지 않게 했다.

<!-- portrait -->

### 4.3 시퀀스 다이어그램 — UC-005 시설별 비교 (+ 취소 환불)

```mermaid
sequenceDiagram
  actor U as 사용자
  participant UI as 웹 UI
  participant API as main.py
  participant V as Pydantic 검증
  participant C as compare.py
  participant E as engine.py
  participant R as refund.py

  U->>UI: 시설·회차 선택, (선택) 취소 사유·취소일
  UI->>API: POST /api/compare {facility_ids, conditions}
  API->>V: RequestConditions 검증 (시간 순서, 지난 날짜, 감면 인원, 취소일)
  V-->>API: 검증 결과
  API->>API: check_against_options (종목·감면 코드), facility_ids 존재 확인
  alt 입력 검증 실패
    API-->>UI: 400 validation_error + fields[]
    UI-->>U: 항목별 오류 표시 (비교 종료)
  else 등록되지 않은 시설
    API-->>UI: 404 facility_not_found
    UI-->>U: 오류 안내 (비교 종료)
  else 검증 통과
  loop 선택한 시설마다 (UC-004 include)
    API->>C: compare_facility(rules, conditions)
    C->>C: 이용일의 규정 기간 1개인지 확인
    C->>C: _closures_on: 정기 휴장 판정
    alt 휴장일
      C-->>C: fee = not_eligible(facility_closed)
    else 영업일
      C->>E: calculate(rules, conditions)
      E-->>C: FeeResult
    end
    opt conditions.cancellation 있음
      C->>R: estimate_cancel_refund(rules, conditions, cancellation, fee)
      R-->>C: CancelRefund
    end
    C->>C: 감면 증빙·신청 기한·보호자 안내 → checklist
    C->>C: 사용한 source_id만 모아 sources 구성
    C-->>API: CompareResult
  end
  API-->>UI: 200 {results[]}
  UI-->>U: 요금·확인 필요 사유·환불·증빙·출처·예약 링크
  end
```

그림 7. UC-005 시퀀스 다이어그램 · 시설별 비교와 취소 환불

반복 구간(loop) 안의 규정 확인과 `calculate` 호출이 include된 UC-004에 해당한다. 시설 1곳만 계산하면(UC-004 단독) 반복이 한 번만 돈다. 비교 경로에는 LLM 호출이 없어 NFR-001(3초)과 NFR-003(LLM 장애 시 동작)을 함께 만족한다.

### 4.4 시퀀스 다이어그램 — UC-002 자연어 질의 파싱

```mermaid
sequenceDiagram
  actor U as 사용자
  participant UI as 웹 UI
  participant API as main.py
  participant P as query_parser.py
  participant G as gemini_extractor.py
  participant GM as Gemini API

  U->>UI: "다음 주 토요일 오후 2시~4시 삼락 테니스"
  UI->>API: POST /api/query/parse {query}
  API->>P: parse_query(query, today, extract)
  P->>P: 길이(500자)·NFKC 정규화
  alt 주민번호·전화·이메일 감지
    P-->>API: llm_failed + 개인정보 안내 (Gemini 호출 없음)
  else
    P->>API: extract(query, today)
    API->>API: 동시 4건·분당 15건 제한, 요청 마감 시간 확인
    API->>G: provider(query, today, deadline)
    G->>GM: generateContent (JSON 스키마)
    alt 형식 오류·5xx
      GM-->>G: 오류
      G-->>API: 예외 → 1회 재시도
    end
    GM-->>G: JSON
    G-->>P: 추출 조건
    P->>P: 선택지·날짜·시간 순서 검증, 누락 항목 질문 생성
    P-->>API: ok / need_more
  end
  API-->>UI: status, conditions, missing_fields, questions
  alt llm_failed
    UI-->>U: 입력 유지하고 직접 입력으로 전환
  else ok / need_more
    UI-->>U: 조건 확인·수정 화면 (확인 후 검색)
  end
```

그림 8. UC-002 시퀀스 다이어그램 · 자연어 질의 파싱

LLM이 돌려준 조건도 직접 입력과 같은 조건 검증을 거친다. 개인정보가 감지되면 Gemini를 호출하지 않으며, LLM이 실패하면 `llm_failed`를 반환한다. 화면은 입력 문장을 유지하고 오류를 안내하며, 사용자가 [직접 입력으로 진행하기] 버튼을 눌러 직접 입력 폼으로 전환할 수 있다.

### 4.5 활동 다이어그램 — 요금 규칙 엔진 `calculate`

```mermaid
flowchart TD
  S([시작: rules, conditions]) --> T{"_check_time<br/>이용일의 시간 규정"}
  T -- 규정 2개 이상 --> NR1[needs_review: rule_conflict]
  T -- 운영시간 밖 --> NE1[not_eligible: outside_hours]
  T -- 회차 불일치 --> NE2[not_eligible: slot_mismatch]
  T -- 허용 시간 길이 아님 --> NE3[not_eligible: duration_not_allowed]
  T -- 통과 또는 규정 없음 --> D{"공휴일 달력이<br/>이용일을 포함?"}
  D -- 예 --> ONE[요일 유형 1가지로 계산]
  D -- 아니오 --> TWO["공휴일인 경우 / 아닌 경우<br/>두 가지 모두 계산"]
  ONE --> CALC
  TWO --> CALC
  subgraph CALC["_calculate (요일 유형별)"]
    B[기본요금 _base_items] --> L[필수 조명 _lighting_items]
    L --> OL[선택 조명 _optional_lighting_items]
    OL --> DC["감면 _discount_items<br/>적용 범위·인원 비율·끝전 처리"]
    DC --> RV{"NeedsReview<br/>발생?"}
    RV -- 예 --> NR2["needs_review<br/>계산된 항목 + 확인 필요 사유, 합계 null"]
    RV -- 아니오 --> PAY["결제 방식별 합산<br/>online_prepay / onsite / unverified<br/>expected_refund = 선결제 후 환급 감면"]
  end
  CALC --> SAME{"두 경우 금액이<br/>같은가?"}
  SAME -- 예 / 1가지 --> OK([calculated 또는 needs_review 반환])
  SAME -- 아니오 --> NR3([needs_review: 공휴일 여부 확인 필요])
```

그림 9. 활동 다이어그램 · 요금 규칙 엔진

각 구간(기본·조명·감면)은 실패해도 다른 구간 계산을 계속하고 사유를 모은다. 그래서 화면은 “기본요금은 계산됨, 감면은 확인 필요”처럼 부분 결과를 보여 줄 수 있다. 공휴일 달력이 이용일을 포함하지 않으면 두 경우를 모두 계산하고, 금액이 같을 때만 확정한다.

### 4.6 활동 다이어그램 — 취소·환불 판정 `estimate_cancel_refund`

```mermaid
flowchart TD
  S([시작: cancellation, fee]) --> M{"이용일에 유효한 환불 규정 중<br/>사유·며칠 전이 맞는 규정"}
  M -- 규정 없음 --> R1[needs_review: rule_missing / rule_not_in_effect]
  M -- 2개 이상 --> R2[needs_review: rule_conflict]
  M -- 1개 --> C1{"환불률이 공식 확인됨?"}
  C1 -- 아니오 --> R3[needs_review: rule_missing]
  C1 -- 예 --> C2{"사유 = 사용자 취소?"}
  C2 -- "아니오 (우천·불가항력)" --> R4["needs_review: facility_check_required<br/>환불률·신청 방법만 안내"]
  C2 -- 예 --> C3{"이 시점에 일반 취소 가능?"}
  C3 -- 아니오 --> R5[needs_review: cancel_not_allowed]
  C3 -- 예 --> C4{"fee가 calculated이고<br/>온라인 선결제만 있고<br/>감면 없음?"}
  C4 -- 아니오 --> R6[needs_review: amount_unverified]
  C4 -- 예 --> C5{"선결제액 × 환불률이<br/>원 단위로 떨어짐?"}
  C5 -- 아니오 --> R7["needs_review: amount_unverified<br/>(끝전 처리 기준 미확인)"]
  C5 -- 예 --> OK(["calculated<br/>refund_amount = 선결제액 × 환불률<br/>cost_after_refund = 선결제액 − 환불액"])
```

그림 10. 활동 다이어그램 · 취소·환불 판정

금액을 확정하는 조건은 DB 계층의 `query_api.user_cancellation_refund`(#32)와 같다. 확정하지 못해도 금액을 0원으로 바꾸지 않고, 확인된 환불률과 신청 방법(`note`)은 그대로 안내한다(3.4절 예시).

### 4.7 상태 다이어그램 — 비교 결과의 판정 상태

```mermaid
stateDiagram-v2
  [*] --> 판정
  판정 --> not_eligible: 휴장일 · 운영시간 밖 · 회차/시간 길이 불일치
  판정 --> needs_review: 규정 없음·충돌·기간 밖 · 공휴일/명절 미확인 · 감면 기준 미확인
  판정 --> calculated: 모든 구간 계산 완료
  calculated --> needs_review: 명절 휴장 여부 미확인 (compare에서 강등)
  not_eligible --> [*]: 금액 없음, 사유 표시
  needs_review --> [*]: 계산된 항목 + 사유 + 공식 출처, 합계 null
  calculated --> [*]: 합계·결제 방식별 금액 표시
```

그림 11. 상태 다이어그램 · 비교 결과의 판정 상태

## 5. 화면 설계

이 장은 C 김승일의 화면 상세 설계 초안을 옮기고, 화면마다 구현 컴포넌트와 호출 API를 덧붙였다. 화면 번호는 SRS 6장의 UI-01~06을 따른다. 캡처는 `develop` 기준 실제 화면이며, 처리 흐름은 2.4절과 4장(그림 7~10)에 있다.

### 5.1 전체 화면 구성

서비스는 한 페이지 안에 상단 메뉴, 서비스 소개, 자연어 입력, 이용 조건 직접 입력, 시설 검색 결과, 시설 비교 결과, 서비스 이용 안내 영역을 차례로 둔다. 화면 전환 없이 아래로 내려가며 단계를 진행한다.

| 화면 (SRS) | 화면 영역 | 구현 컴포넌트 | 호출 API | 그림 |
|---|---|---|---|---|
| — | 상단 메뉴, 서비스 소개 | `Header`, `HeroBanner` | — | 12 |
| UI-01 조건 입력 | 직접 입력, AI 자연어 입력 | `SearchForm`, `NaturalLanguageInput` | API-05 (선택지) | 13, 14 |
| UI-02 조건 확인·수정 | AI 추출 조건 확인, 누락 조건 안내 | `NaturalLanguageInput` | API-01 | 15, 16 |
| UI-03 후보 목록 | 시설 검색 결과, 결과 없음 안내 | `FacilityList` | API-02 | 17, 24 |
| UI-04 시설 상세·시간 선택 | 시설 상세, 회차·시간 선택 | `FacilityList` | API-03 | 18 |
| UI-05 비교 결과 | 예상요금·감면 비교, 예상 환불 | `FeeResult` | API-06 | 19, 20 |
| UI-06 준비사항·공식 정보 | 예약·취소 조건, 증빙서류, 출처, 공식 예약 링크 | `FeeResult`, `FacilityList` | API-06 (`checklist`) | 21, 22 |
| — | 서비스 이용 안내 (참고용 고지) | `App.jsx` | — | 23 |

![그림 12](images/sdd_ui/ui01.png)
그림 12. 메인 화면

### 5.2 이용 조건 입력 (UI-01)

**직접 입력 화면.** 종목, 지역, 이용 날짜, 희망 시작·종료시간, 전체 인원, 감면 유형, 선택 조명 사용 시간(분), 취소·미이용 조건을 입력한 뒤 [시설 검색하기]를 누른다. 입력값은 검색 전에 화면에서 먼저 검사한다(예: 조명 사용 시간은 0 이상의 정수이고 이용 시간보다 길 수 없다).

![그림 13](images/sdd_ui/ui02.png)
그림 13. 직접 입력 화면

**AI 자연어 입력 화면.** 원하는 이용 조건을 문장(최대 500자)으로 입력하고 [입력 조건 확인하기]를 누른다. [직접 입력으로 진행하기]를 눌러 직접 입력으로 바꿀 수도 있다.

![그림 14](images/sdd_ui/ui03.png)
그림 14. AI 자연어 입력 화면

### 5.3 AI 조건 확인 및 수정 (UI-02)

**AI 추출 조건 확인 화면.** 문장에서 추출한 조건을 입력 칸에 채워 보여 준다. 사용자는 값을 확인·수정한 뒤 [확인한 조건으로 검색 준비]를 눌러 검색 조건에 적용한다. AI는 조건만 추출하고 요금은 계산하지 않는다(AI-REQ-005).

![그림 15](images/sdd_ui/ui04.png)
그림 15. AI 추출 조건 확인 화면

**AI 누락 조건 안내 화면.** 필수 조건(날짜·시간·인원 등)이 빠지면 "추가 확인이 필요한 항목"으로 질문을 보여 주고, 사용자가 빈 칸을 채우도록 한다(AI-REQ-002).

![그림 16](images/sdd_ui/ui05.png)
그림 16. AI 누락 조건 안내 화면

### 5.4 시설 검색 결과 (UI-03)

**시설 검색 결과 화면.** 입력한 종목·지역에 맞는 후보 시설을 카드로 보여 준다. 카드마다 휴장 여부와 희망 이용시간 기준 이용 가능 여부가 표시되며, [비교 대상에 포함]을 체크한 시설을 [선택한 시설 N곳 비교하기]로 비교한다.

![그림 17](images/sdd_ui/ui06.png)
그림 17. 시설 검색 결과 화면

### 5.5 시설 상세 및 이용시간 선택 (UI-04)

**시설 상세 및 선택 화면.** 비교 대상으로 고른 시설의 연락처, 운영시간, 휴장 안내와 이용 가능 시간 조건(최대 이용시간, 하루 이용 한도)을 보여 준다. 고정 회차 시설(`fixed_slot`)은 희망 이용시간과 맞는 회차를 자동으로 고르고, 자유 선택 시설(`flexible`)은 규정 범위 안에서 시작·종료시간을 지정한다.

![그림 18](images/sdd_ui/ui07.png)
그림 18. 시설 상세 및 선택 화면

### 5.6 시설 비교 결과 (UI-05)

**예상요금 및 감면 비교 화면.** 선택한 시설별로 기본 이용요금, 조명료, 감면액, 예상 총 이용요금을 보여 준다. 조명료는 조명을 사용할 때만 요금 내역에 나온다. 결제 방식과 규정에 따라 최초 결제 예상액과 예상 감면 환급액, 결제 방식별 금액(온라인 선결제, 현장 결제, 결제 방식 미확인)을 나누어 표시한다. 확인되지 않은 금액은 합계 대신 "확인 필요"와 사유를 보여 준다. 그림 19는 4명 중 1명이 감면 대상(50%)인 경우로, 인원 비례로 기본요금의 12.5%가 감면되었다(8,000원 → 1,000원, 6,000원 → 750원).

![그림 19](images/sdd_ui/ui08.png)
그림 19. 예상요금 및 감면 비교 화면

**취소·미이용 예상 환불 화면.** 입력 단계에서 취소·미이용 사유와 예상 취소일을 넣으면(위), 시설별로 취소 시점, 적용 환불률, 예상 취소 환불액, 환불 규정과 출처를 보여 준다(아래). 규정이 불명확하면 "확인 필요"로 표시하며, 감면에 따른 환급과 취소에 따른 환불은 따로 표시한다.

![그림 20](images/sdd_ui/ui09.png)
그림 20. 취소·미이용 예상 환불 화면 (위: 취소 조건 입력, 아래: 결과)

### 5.7 이용 전 준비사항 및 공식 정보 (UI-06)

**예약 조건 및 준비사항 화면.** 시설별 예약·취소·환불 조건과 상세 환불 규정, 감면 증빙서류와 신청 기한·절차, 이용 시 주의사항을 보여 준다. 준비사항은 `/api/compare` 응답의 `checklist`로 받는다.

![그림 21](images/sdd_ui/ui10.png)
그림 21. 예약 조건 및 준비사항 화면

**공식 예약 링크 및 출처 화면.** 규정 출처 링크와 자료 확인일, [공식 예약 사이트 이동] 버튼을 보여 준다(왼쪽). 버튼을 누르면 해당 시설의 외부 공식 예약 사이트가 열린다(오른쪽, 부산시 통합예약시스템). 본 서비스는 예약·결제를 직접 하지 않는다.

![그림 22](images/sdd_ui/ui11.png)
그림 22. 공식 예약 링크·출처 영역(왼쪽)과 이동 대상 외부 예약 사이트(오른쪽)

### 5.8 서비스 이용 안내

**서비스 이용 안내 화면.** 본 서비스는 시설별 이용 조건과 예상요금을 비교하기 위한 참고용 정보이며, 실제 예약 가능 여부와 최종 요금·환불 금액은 공식 안내에서 확인해야 한다는 점을 페이지 하단에 고지한다.

![그림 23](images/sdd_ui/ui12.png)
그림 23. 서비스 이용 안내 화면

### 5.9 예외 처리 및 모바일 화면

**검색 결과 없음 화면.** 조건에 맞는 시설이 없으면 "검색 결과가 없습니다"와 함께 검색 가능한 다른 지역을 안내해 조건을 바꾸도록 한다. 검색 전에는 "아직 시설을 검색하지 않았습니다", 비교 전에는 "아직 조회된 결과가 없습니다"를 표시한다.

![그림 24](images/sdd_ui/ui13.png)
그림 24. 검색 결과 없음 화면 (위: 조건 입력, 아래: 안내)

**모바일 반응형 화면.** 좁은 화면에서는 입력 칸과 결과 카드를 한 열로 배치해 조건 입력과 검색·비교 결과를 확인할 수 있게 한다(NFR-008).

![그림 25](images/sdd_ui/ui14.png)
그림 25. 모바일 반응형 화면 (왼쪽 위부터 AI 입력, 직접 입력, 감면·취소 입력, 검색·비교 결과)

### 5.10 사용자 이용 순서

1. 직접 입력: 메인 화면 → 이용 조건 직접 입력 → 시설 검색 → 시설 및 이용시간 선택 → 비교 결과 확인 → 준비사항·공식 예약 링크 확인
2. AI 입력: 메인 화면 → 자연어 입력 → 추출 조건 확인·수정 후 적용 → 시설 검색 → 시설 및 이용시간 선택 → 비교 결과 확인 → 준비사항·공식 예약 링크 확인
3. 취소·미이용 예상 환불이 필요하면 조건 입력 단계에서 사유와 예상 취소일을 지정하고, 비교 결과에서 환불 정보를 확인한다.
