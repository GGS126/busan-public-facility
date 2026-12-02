# 부산 공공시설 이용조건 비교·판정 서비스

**시설마다 다른 요금·감면·취소 규정을, 같은 이용조건으로 비교합니다.**

부산 공공체육시설의 공식 안내를 구조화한 SQLite 데이터와 규칙 엔진으로 예상 이용요금을 계산하는 팀 프로젝트입니다. 자연어 입력은 Gemini가 조건으로 변환하고, 금액 계산은 규칙 엔진이 담당합니다.

[서비스 이용하기](https://busan-public-facility.onrender.com/) · [2분 시연 영상](docs/demo/service-demo.mp4) · [최종 문서](docs/README.md) · [실행 안내](docs/공통%20실행%20및%20검사%20안내.md)

![서비스 시작 화면](docs/images/sdd_ui/ui01.png)

> 공개 서비스는 무료 호스팅을 사용해 첫 접속이 늦거나 이용이 제한될 수 있습니다. 로컬 실행도 지원합니다. 제공 금액은 참고용이며, 최종 규정과 실제 예약 가능 여부는 공식 기관에서 확인해 주세요.

## 주요 기능

| 기능 | 제공 내용 |
|---|---|
| 조건 입력 | 종목·지역·날짜·이용시간·인원·감면 조건을 직접 입력하거나 자연어에서 추출 후 확인·수정 |
| 시설 검색 | 테니스 4곳·축구 4개 등록 항목의 지역·회차·운영시간·정기 휴장 안내 |
| 요금 비교 | 기본요금·조명료·인원별 감면과 최초 결제액·감면 환급액 구분 |
| 취소 환불 비교 | 취소일·사유에 따른 예상 환불액과 취소 후 부담액 안내 |
| 이용 준비 | 감면 증빙·신청 기한·규정 출처·확인일·공식 예약 링크 제공 |
| 불확실성 안내 | 계산 완료·확인 필요·이용 불가를 구분하고, 근거가 없는 금액은 임의로 계산하지 않음 |

실제 예약·결제·환불 접수, 실시간 잔여석 조회는 제공하지 않습니다. 화명 축구 주간·야간은 별도 규정 항목으로 등록하며, 부산 전체 시설을 지원하는 서비스는 아닙니다.

<details>
<summary>시설 비교 화면 보기</summary>

![시설별 예상요금 비교 화면](docs/images/sdd_ui/ui08.png)

</details>

## 설계

```mermaid
flowchart LR
    UI[React · Vite] --> API[FastAPI]
    API -->|서버 시작 시 규정 로딩| DB[(SQLite)]
    API -->|자연어 조건 추출| AI[Gemini API]
    API -->|요금·감면 계산| Engine[규칙 엔진]
    API -->|취소일·사유별 계산| Refund[취소 환불 모듈]
```

- **이해와 계산 분리:** AI가 추출한 조건은 사용자가 확인한 뒤 직접 입력과 같은 검증을 거칩니다. 금액은 공식 규정 데이터로 계산합니다.
- **규정과 코드 분리:** `database/*.json`을 검증·적재한 SQLite에서 시설별 규정을 읽습니다. 규정 변경 후에는 DB 재생성과 서버 재시작이 필요합니다.
- **장애 시 핵심 기능 유지:** Gemini 키가 없거나 호출에 실패해도 직접 입력·검색·비교를 사용할 수 있습니다.
- **배포:** Docker 한 이미지에 빌드 화면과 FastAPI를 포함해 한 HTTPS 주소에서 제공합니다.

| 영역 | 기술 |
|---|---|
| 화면 | React 19 · JavaScript/JSX · Vite 8 |
| API·검증 | Python 3.13 · FastAPI · Pydantic |
| 데이터·계산 | SQLite · JSON 규정 데이터 · Python 규칙 엔진 |
| 자연어 입력 | Gemini API |
| 검사·배포 | pytest · Node.js test runner · Playwright · GitHub Actions · Docker · Render |

[시스템 설계와 핵심 UML](docs/SDD_최종.md)에서 컴포넌트·데이터 모델·호출 흐름을 확인할 수 있습니다.

## 빠른 실행

Python 3.13과 Node.js 24/npm을 준비합니다. 아래는 **Windows PowerShell** 기준이며, 저장소 루트에서 실행합니다. 최초 의존성 설치에는 인터넷이 필요합니다.

```powershell
git clone https://github.com/GGS126/busan-public-facility.git
cd busan-public-facility
git switch main

py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci --prefix frontend
npm run build --prefix frontend
.\.venv\Scripts\python.exe scripts/start_service.py
```

브라우저에서 **http://127.0.0.1:8000**을 엽니다. DB가 없으면 포함된 JSON으로 생성합니다. 종료는 터미널에서 `Ctrl+C`입니다. API 문서는 `/docs`, 상태 확인은 `/api/health`에서 제공합니다.

자연어 입력은 서버의 `GEMINI_API_KEY` 환경변수를 설정한 뒤 재시작하면 사용할 수 있습니다. 위 시작 스크립트는 `.env`를 자동으로 읽지 않습니다. 키를 브라우저 코드나 `VITE_` 환경변수에 넣지 마세요. **직접 입력과 비교에는 키가 필요하지 않습니다.**

macOS/Linux에서는 `python3.13 -m venv .venv`와 `.venv/bin/python`을 사용하고, npm 명령은 동일하게 실행합니다. 개발 서버 분리 실행·환경파일 설정·오류 해결은 [상세 실행 안내](docs/공통%20실행%20및%20검사%20안내.md), Docker 실행은 [배포 안내](docs/배포%20및%20시연%20안내.md)를 참고해 주세요.

## 테스트와 검증

```powershell
# 저장소 루트: 임시 DB 생성·감사·API 시작 확인·백엔드/DB 테스트
.\.venv\Scripts\python.exe scripts/check_backend.py

# 프론트 테스트·린트·운영 빌드
npm test --prefix frontend
npm run lint --prefix frontend
npm run build --prefix frontend
```

**2026-11-30 최종 보고서 기준:** 백엔드 417건·DB 18건·프론트 80건 통과. 공식 정답 사례 35건은 백엔드 417건에 포함하며, ‘확인 필요’가 기대 결과인 사례도 포함합니다. Chrome·Edge와 공개 서비스의 예열·순차 비교를 각각 측정했습니다.

실제 Gemini 평가(11/27)는 일반 문장 16건의 조건 추출 일치와 개인정보 차단 2건을 별도로 확인했습니다. 자동 회귀 검사는 실제 모델을 호출하지 않으며, 사전 AI 정확도 합격 목표치는 정하지 않았습니다. 일부 출처의 이용허락범위, 실제 모바일 기기, LLM 성공 전용 로그 및 동시 부하 검증은 완료 범위에 포함하지 않습니다.

[테스트 결과서](docs/테스트결과서_최종.md) · [측정 근거](docs/test-results/) · [GitHub Actions](https://github.com/GGS126/busan-public-facility/actions)

## 프로젝트 문서

| 문서 | 웹에서 읽기 | PDF |
|---|---|---|
| 최종 계획서 | [범위·일정·역할](docs/프로젝트_계획서_최종.md) | [PDF](docs/final/01_최종계획서.pdf) |
| 요구사항분석서 | [기능·비기능·인수 기준](docs/요구사항명세서_SRS_최종.md) | [PDF](docs/final/02_최종요구사항분석서.pdf) |
| 설계서 | [아키텍처·UML·화면](docs/SDD_최종.md) | [PDF](docs/final/03_최종설계서.pdf) |
| 테스트결과서 | [시험 사례·결과·한계](docs/테스트결과서_최종.md) | [PDF](docs/final/04_테스트결과서.pdf) |

초기 설계와 초안은 개발 이력으로 보존했습니다. 현재 기준과 과거 자료의 구분은 [문서 안내](docs/README.md)에서 확인할 수 있습니다.

## 팀원과 기여

소프트웨어공학 02분반 5팀 · 2026년 팀 프로젝트

| 팀원 | 주요 구현·검증 | 문서·통합 |
|---|---|---|
| 김규성 | 자연어 조건 추출·검색 연동, CI·배포·통합 점검 | 계획서·통합 테스트결과서, 최종 검토·취합 |
| 왕연호 | SQLite DB·공식 규정, 감면·환불·증빙 데이터 검증 | 요구사항분석서, DB·규정 시험 자료 |
| 김승일 | 직접/자연어 입력, 검색·비교·감면·취소 환불 UI | 화면 구성·스크린샷·사용 흐름 |
| 배승환 | API·규칙 엔진·DB 어댑터, 계산·예외·환불 검사 | 설계서, 계산·예외 시험 자료 |

## 저장소 구조

```text
backend/     FastAPI · 규칙 엔진 · 자연어 추출 · 백엔드 테스트
frontend/    React 화면 · API 연결 · 프론트 테스트
database/    공식 규정 JSON · SQLite 스키마/적재 · 정답 사례
scripts/     공통 검사 · 서비스 시작 · 배포/브라우저/AI 검증
docs/        최종 문서 · PDF · 화면 · 시연 영상 · 시험 근거
.github/     CI · 컨테이너 검사 · 협업 템플릿
```

`main`은 최종 통합본, `develop`은 개발 통합 이력입니다. 작업별 PR과 초기 자료는 프로젝트 진행 기록으로 남겨 두었습니다. 소스와 기관별 규정·이미지의 이용허락범위는 별도이며, 저장소 공개만으로 자유로운 재사용 권한을 보장하지 않습니다.
