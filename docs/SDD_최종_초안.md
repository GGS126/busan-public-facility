# SDD 최종본 초안 — 2장 아키텍처 · 4장 UML

이력 문서입니다. 아래 내용은 작성 당시 제안·검증 범위이며 현재 작업 지시나 최종 명세가 아닙니다. 현재 기준은 [문서 안내 및 변경 대조](문서_안내_및_변경_대조.md)를 확인하세요.

> 기준: `origin/develop` `527e045` (#34~#37 모두 병합된 시점). 다이어그램은 Mermaid로 썼다. GitHub·VS Code에서 바로 보이고, docx에 넣을 때는 https://mermaid.live 에서 PNG/SVG로 내보낸다.
> 표시: **[변경]** v0.1에서 바뀐 내용, **[미구현]** 설계했지만 구현하지 않은 내용.

---

## 0. v0.1 → 최종 변경 요약 (문서 개정 이력·발표용)

| 항목 | v0.1 설계 | 최종 구현 | 변경 이유 |
|---|---|---|---|
| 프론트 언어 | React + TypeScript | React + **JavaScript(JSX)**, Vite | 팀원 숙련도, 일정 |
| LLM | 미정(구조화 출력 지원 상용 LLM) | **Google Gemini** (`gemini_extractor.py`) | 무료 한도, JSON 스키마 출력 지원 |
| 규정 저장 | SQLite 또는 PostgreSQL | **SQLite** 한 가지 (`database/schema.sql`) | 시설 8곳 규모에 충분 |
| 체크리스트 API(API-07) | 별도 `POST /api/checklist` | **[변경]** `POST /api/compare` 응답의 `checklist`·`checklist_review_items`에 포함 | 비교와 같은 조건·규정을 쓰므로 호출 1번으로 줄임 |
| 결과 설명 API(API-04) | `POST /api/explain` (후순위) | **[미구현]** | FR-013 후순위, 핵심 흐름 우선 |
| 취소·환불 | 비교표의 환불 조건 문구만 | **[변경]** `conditions.cancellation` 입력 시 예상 환불액 계산(`refund.py`) | 사용자 취소 환불액을 직접 알려 달라는 요구 |
| 감면 입력 | `discount_types` 목록 | `discounts`(유형·대상 인원·대표자 여부) 추가 | 인원별 감면 계산 |
| 정기 휴장 | 언급 없음 | **[변경]** 요금 계산 전에 휴장일 판정 | 휴장일에 요금이 나오는 오류 방지 |
| 시간 선택 | 시작·종료 시각 | 고정 회차(`fixed_slot`) / 자유 선택(`flexible_interval`) 두 방식 | 시설마다 예약 단위가 다름 |
| 로깅(COMP-13) | 별도 컴포넌트 | Python `logging`으로 각 모듈에서 기록, 요청 본문은 기록 안 함 | 규모상 별도 모듈 불필요 |
| 배포 | Docker, 무료 호스팅 | Docker + Render (#36) | — |
| CI | GitHub Actions + pytest | Windows·Ubuntu 백엔드, 프론트 린트·빌드, 컨테이너 검사 (#35, #36) | — |

---

## 2. 아키텍처 설계 (최종)

### 2.1 설계 원칙 — 구현에서 지킨 방식

| 원칙 | 실제 구현 |
|---|---|
| 이해와 계산의 분리 | LLM(Gemini)은 `/api/query/parse`에서만 호출한다. `engine.py`는 LLM·DB·현재 시각을 import하지 않는 순수 함수다. |
| 규정은 코드가 아닌 데이터 | 시설별 요금·감면·환불·휴장·시간 규칙은 `database/*.json` → `load.py` → SQLite. 엔진은 규칙 유형만 해석한다. |
| LLM 없이도 핵심 흐름 동작 | 직접 입력 → 검색 → 비교 경로에 LLM 호출이 없다. `GEMINI_API_KEY`가 없어도 서버가 동작한다. |
| 모든 결과에 근거 | `FeeItem`·`ReviewItem`·`CancelRefund`마다 `source_id`가 있고, 응답 `sources`에 사용한 출처만 담는다. |
| 추정하지 않음 | 규칙이 없거나 충돌하거나 금액이 불확실하면 `needs_review`와 사유 코드(`ReviewItem.code`)를 반환하고 금액은 `null`로 둔다. |

### 2.2 아키텍처 스타일과 실제 모듈

계층형 구조(표현–애플리케이션–데이터)에 외부 LLM 어댑터와 오프라인 적재 파이프라인을 붙인 구조를 유지했다.

| 계층 | COMP | 실제 모듈 |
|---|---|---|
| 표현 | COMP-01 웹 UI | `frontend/src/App.jsx`, `components/`(SearchForm, NaturalLanguageInput, FacilityList, FeeResult), `api/compare.js` |
| 애플리케이션 | COMP-02 API 컨트롤러 | `backend/app/main.py` (라우팅, 오류 형식 통일, 예외 처리기) |
| | COMP-03 질의 해석 | `backend/app/query_parser.py` (개인정보 차단, 추출값 정규화·누락 질문) |
| | COMP-04 조건 검증 | `backend/app/models.py`의 Pydantic 모델(`Conditions`, `RequestConditions`, `FacilitySearchConditions`) + `main.check_against_options` |
| | COMP-05 시설 검색 | `main.search_facilities` + `backend/app/facility_catalog.py` |
| | COMP-06 요금 규칙 엔진 | `backend/app/engine.py` |
| | COMP-07 비교 서비스 | `backend/app/compare.py` (휴장 판정, 조건 묶기, 출처 수집), `backend/app/refund.py` (취소 환불) |
| | COMP-08 체크리스트 | `compare.py` 안에서 감면 증빙서류·신청 기한·보호자 안내 생성 **[변경]** |
| | COMP-09 결과 설명 | **[미구현]** |
| | (상세) | `backend/app/detail.py` (시설 상세·이용일의 시간 선택지) |
| | (선택지) | `backend/app/options.py` (종목·지역·감면 선택지) |
| 데이터 | COMP-10 시설·규정 저장소 | `backend/app/repository.py` (SQLite → `FacilityRules` 메모리 캐시), `database/query_api.py` (검색용 SQL 조회) |
| 외부 연계 | COMP-11 LLM 어댑터 | `backend/app/gemini_extractor.py` + `main.parse_with_options`(타임아웃·재시도·호출 제한) |
| 오프라인 | COMP-12 데이터 적재 | `database/build_db.py`, `load.py`, `audit_checks.py`, 시설별 규정 JSON |
| 공통 | COMP-13 로깅 | Python `logging`, 요청 본문·API 키 미기록 **[변경]** |

### 2.3 아키텍처 다이어그램

```mermaid
flowchart LR
  subgraph Client["브라우저"]
    UI["COMP-01 웹 UI<br/>React + Vite"]
  end

  subgraph Server["백엔드 · FastAPI (Python)"]
    API["COMP-02 API 컨트롤러<br/>main.py"]
    VAL["COMP-04 조건 검증<br/>Pydantic models.py"]
    subgraph AI["AI 처리 (실패해도 핵심 흐름 유지)"]
      QP["COMP-03 질의 해석<br/>query_parser.py"]
      GX["COMP-11 LLM 어댑터<br/>gemini_extractor.py"]
    end
    SEARCH["COMP-05 시설 검색<br/>facility_catalog.py"]
    CMP["COMP-07·08 비교·체크리스트<br/>compare.py"]
    ENG["COMP-06 요금 규칙 엔진<br/>engine.py (순수 함수)"]
    REF["취소 환불<br/>refund.py"]
    REPO["COMP-10 규정 저장소<br/>repository.py (시작 시 메모리 적재)"]
  end

  DB[("SQLite<br/>facilities.sqlite3")]
  HOL[["holidays_kr.json<br/>공휴일 달력"]]
  GEM(["Google Gemini API"])

  subgraph Offline["오프라인 적재 (COMP-12)"]
    JSON[["시설별 규정 JSON<br/>공식 자료 기반"]]
    LOAD["build_db.py · load.py<br/>audit_checks.py"]
  end

  UI -- "REST/JSON (HTTPS)" --> API
  API --> VAL
  API --> QP --> GX -- "API 키는 서버 환경변수" --> GEM
  API --> SEARCH --> DB
  API --> CMP --> ENG
  CMP --> REF
  CMP --> REPO
  REPO --> DB
  REPO --> HOL
  JSON --> LOAD --> DB
```

설명: 브라우저는 백엔드만 호출하고 Gemini 키는 서버에만 있다(NFR-005). 규정은 서버 시작 시 `repository.py`가 SQLite에서 읽어 `FacilityRules` 객체로 메모리에 올리며, 비교 요청은 DB나 LLM을 호출하지 않는다(NFR-001). DB를 다시 만들면 서버를 재시작해야 반영된다. 검색은 `facility_catalog.py`가 DB 파일 버전 기준 캐시로 조회한다.

### 2.4 주요 처리 흐름

1. 직접 입력이면 `GET /api/facilities/options`로 선택지를 받아 조건을 고른다. 자연어 입력이면 `POST /api/query/parse`가 개인정보를 확인한 뒤 Gemini로 조건을 추출하고, 사용자가 화면에서 확인·수정한다.
2. `POST /api/facilities/search`가 종목·지역으로 후보를 찾고, 이용일의 휴장 여부와 시간 규정으로 `time_check`(eligible / unknown / not_eligible)를 붙여 가능한 시설부터 정렬한다.
3. 사용자가 시설과 회차·시간을 고르면 `GET /api/facilities/{id}?date=`로 상세와 시간 선택지를 받는다.
4. `POST /api/compare`가 시설마다 **규정 기간 확인 → 정기 휴장 판정 → 요금 계산 → (선택) 취소 환불 → 증빙 체크리스트 → 출처 수집** 순서로 처리한다.
5. 화면은 금액, 확인 필요 사유, 예약·취소 조건, 증빙, 출처·확인일, 공식 예약 링크를 보여 준다.
6. Gemini가 실패하거나 시간을 넘기거나 호출 제한에 걸리면 `llm_failed`를 반환하고, 화면은 입력을 유지한 채 직접 입력으로 전환한다.

### 2.5 기술 스택 (최종)

| 구분 | 사용 기술 | 비고 |
|---|---|---|
| 프론트엔드 | React 19.3.1, JavaScript(JSX), Vite 8.3.6, ESLint 10.14.0 / Node.js 24 | `frontend/package-lock.json`, CI |
| 백엔드 | Python 3.13, FastAPI 0.162.0, Pydantic 2.14.3, Uvicorn 0.54.0 | `backend/requirements.txt` |
| DB | SQLite (스키마 `database/schema.sql`) | 테이블 12개, 뷰 2개 (`database/facilities.sqlite3`) |
| LLM | Google Gemini (`GEMINI_MODEL` 환경변수, 기본값은 `gemini_extractor.DEFAULT_MODEL`) | JSON 스키마 출력, 타임아웃, 재시도 1회, 동시 4건·분당 15건 제한 |
| 테스트 | pytest(백엔드·DB), 프론트 `node:test` | — |
| 협업·CI | GitHub, GitHub Actions | #35 |
| 배포 | Docker, Render | #36 |

### 2.6 NFR 대응 — 구현 근거 보강

| NFR | 구현 근거 |
|---|---|
| NFR-001 응답 시간 | 비교 경로는 메모리 규정만 사용. 로컬 2곳 비교 30회 P95 47.3ms(#37, 공개 배포 결과 아님) |
| NFR-002 정확도 | `engine.py` 순수 함수, 공식 요금표 기반 정답 사례(`database/*test_cases.json`)를 테스트로 고정 |
| NFR-003 오류 복구 | `parse_with_options`: 요청 마감 시간, 형식 오류·5xx 1회 재시도, 실패 시 `llm_failed` |
| NFR-004 개인정보 | `query_parser.SENSITIVE_PATTERN`(주민번호·전화·이메일)이 맞으면 Gemini로 보내지 않음. 감면은 인원수만 받음. 검증 오류 응답에 입력값을 다시 담지 않음 |
| NFR-005 보안 | 키는 `GEMINI_API_KEY` 환경변수, 프론트는 `/api/*`만 호출 |
| NFR-006 이용조건 | `sources.verification_level`·`checked_on` 저장. 라이선스 미확인 항목은 NULL로 두고 임의 확정하지 않음 |
| NFR-010 유지보수 | 시설 추가는 규정 JSON 추가 → `build_db.py` → 서버 재시작 |
| NFR-011 로그 | 실패 유형·상태 코드·시도 횟수만 기록, 예외 메시지(요청 문장·키가 섞일 수 있음)는 기록 안 함 |

### 2.7 외부 API 최종 목록 (3.3절 교체용)

| ID | 메서드·경로 | 입력 | 출력 | 상태 |
|---|---|---|---|---|
| API-01 | `POST /api/query/parse` | `{query}` (500자 이내) | `status`(ok / need_more / llm_failed), `conditions`, `missing_fields`, `questions`, `message` | 구현 |
| API-02 | `POST /api/facilities/search` | `{conditions}` (종목, 지역, 날짜, 시간 선택) | `results[]`(시설, `time_options`, `time_check`, `closure`), `alternatives` | 구현 |
| API-03 | `GET /api/facilities/{id}?date=` | 시설 ID, 이용일 | 주소·연락처·운영시간·휴장 안내·예약 URL·`time_options`·출처 | 구현 |
| API-04 | `POST /api/explain` | — | — | **미구현** |
| API-05 | `GET /api/options`, `GET /api/facilities/options` | 없음 | 종목·지역·감면 유형 선택지 | 구현 |
| API-06 | `POST /api/compare` | `{facility_ids[], conditions}` (+ `discounts`, `optional_lighting_minutes`, `cancellation`) | 시설별 `fee`, `terms`, `checklist`, `checklist_review_items`, `sources`, `cancel_refund` | 구현 |
| API-07 | (API-06에 통합) | — | `checklist` 필드 | **변경** |

공통 오류 형식: `{"error": {"code", "message", "fields"?}}` — 400 `validation_error`(항목별 `field`·`code`·`message`), 404 `facility_not_found`·`not_found`, 405 `method_not_allowed`(Allow 헤더 유지), 503 `facility_catalog_unavailable`, 500 `internal_error`.

---

## 4. 상세 설계 (UML)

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

설명: 모든 규칙은 시설이 아니라 **규정 기간(`rule_sets`)**에 붙는다. 이용일이 `effective_from~effective_to` 안에 있는 규정만 쓰며(겨울/하반기 요금 등), 규정 기간마다 출처가 하나씩 연결돼 결과의 출처 표시로 이어진다.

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

  class EffectivePeriod {
      effective_from
      effective_to
      +in_effect(day)
  }
  class FacilityRules {
    facility_id; name
    +terms_on(day) Terms
    +source_on(day) str
  }
  class FeeRule
  class DiscountRule {
      rate / fixed_amount
      applies_to: base | base_and_lighting
      method: onsite | prepay_refund
      stackable
      rounding
      required_documents
      application_deadline
      guardian_note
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
      slots
      max_minutes
      allowed_minutes
  }
  class ClosureRule {
      type: annual_date | exact_date | holiday_code
      value
      note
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
  EffectivePeriod <|-- FeeRule
  EffectivePeriod <|-- DiscountRule
  EffectivePeriod <|-- RefundRule
  EffectivePeriod <|-- TimePolicy
  EffectivePeriod <|-- ClosureRule
  FacilityRules *-- FeeRule
  FacilityRules *-- DiscountRule
  FacilityRules *-- RefundRule
  FacilityRules *-- TimePolicy
  FacilityRules *-- ClosureRule
  FacilityRules *-- Source
  FacilityRules o-- HolidayCalendar

  class CompareResult {
      facility_id
      facility_name
      checklist: list~str~
  }
  class FeeResult {
    status: calculated | needs_review | not_eligible
    total; payment_due; online_prepay; onsite_payment
    payment_unverified; expected_refund; net_cost_after_refund
  }
  class FeeItem {
      type: base | lighting | discount
      amount
      rule_id
      source_id
      method?
      payment?
  }
  class ReviewItem {
      code
      target
      reason
      source_id
  }
  class CancelRefund {
      status
      days_before
      rate_percent
      refund_amount
      cost_after_refund
      note
      source_id
  }
  class Terms
  CompareResult *-- FeeResult
  CompareResult *-- Terms
  CompareResult o-- CancelRefund
  CompareResult o-- Source
  CompareResult o-- ReviewItem : checklist_review_items
  FeeResult *-- FeeItem
  FeeResult o-- ReviewItem
  CancelRefund o-- ReviewItem

  class compare_py {
    <<module COMP-07>>
    +compare_facility(rules, conditions) CompareResult
    -_fee_with_closure()
    -_closures_on()
  }
  class engine_py {
    <<module COMP-06, pure>>
    +calculate(rules, conditions) FeeResult
    -_check_time()
    -_base_items() / _lighting_items() / _optional_lighting_items()
    -_discount_items()
  }
  class refund_py {
    <<module>>
    +estimate_cancel_refund(rules, conditions, cancellation, fee) CancelRefund
    -_matching_rule()
  }
  class repository_py {
    <<module COMP-10>>
    +load_sqlite_rule_data(path) RuleData
  }
  compare_py ..> engine_py : calculate
  compare_py ..> refund_py : estimate_cancel_refund
  compare_py ..> FacilityRules
  compare_py ..> CompareResult : creates
  repository_py ..> FacilityRules : creates
```

설명: 모든 규칙 클래스는 `EffectivePeriod`를 상속해 `in_effect(이용일)`로 유효 규정을 고른다. `engine`은 `FacilityRules`와 `Conditions`만 받아 `FeeResult`를 돌려주는 순수 함수라 DB·LLM 없이 단위 테스트할 수 있다(NFR-002, AI-REQ-005). 감면 환급(`FeeResult.expected_refund`)과 취소 환불(`CancelRefund`)은 서로 다른 클래스로 나눠 화면에서 섞이지 않게 했다.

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

설명: 각 구간(기본·조명·감면)은 실패해도 다른 구간 계산을 계속하고 사유를 모은다. 그래서 화면은 "기본요금은 계산됨, 감면은 확인 필요"처럼 부분 결과를 보여 줄 수 있다. 공휴일 달력이 이용일을 포함하지 않으면 두 경우를 모두 계산하고, 금액이 같을 때만 확정한다.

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

설명: 금액을 확정하는 조건은 DB 계층의 `query_api.user_cancellation_refund`(#32)와 같다. 확정하지 못해도 금액을 0원으로 바꾸지 않고, 확인된 환불률과 신청 방법(`note`)은 그대로 안내한다.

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

---

## (참고) 5장 테스트 결과에 넣을 자료 위치

| 대상 | 테스트 파일 |
|---|---|
| 규칙 엔진 | `backend/tests/test_engine.py`, `test_holidays.py`, `test_options.py` |
| 비교·휴장·환불 | `backend/tests/test_compare.py`, `test_sqlite_compare.py`, `database/test_refund_alignment_33.py` |
| API·검증 오류 | `backend/tests/test_api.py`, `test_sqlite_api.py` |
| 자연어 파싱 | `backend/tests/test_query_parse.py` |
| DB 규정·정답 사례 | `backend/tests/test_sqlite_rules.py`, `database/test_compare_api.py`, `test_discount_followup_db.py`, `database/*test_cases.json` |

develop `527e045` 기준 수치: 백엔드 417개, DB 18개, DB 감사 41개, 프론트 단위 80개 전부 통과, GitHub CI 통과.
