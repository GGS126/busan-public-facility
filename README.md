# 체크핏

<img src="docs/images/checkfit-logo.png" alt="체크핏 — 스포츠 시설 비교 서비스" width="640">

**부산 공공체육시설의 요금·감면·취소 환불을 같은 이용조건으로 비교합니다.**

[서비스 이용](https://busan-public-facility.onrender.com/) · [시연 영상](docs/demo/service-demo.mp4) · [최종 문서](docs/README.md) · [최종 릴리스](https://github.com/GGS126/busan-public-facility/releases/tag/v1.0.0)

## 주요 기능

- **조건 입력:** 직접 입력 또는 Gemini 자연어 추출 후 확인·수정
- **시설 검색:** 테니스 4곳·축구 4개 등록 항목의 회차·운영시간·휴장 안내
- **비용 비교:** 기본요금·조명료·인원별 감면·예상 취소 환불 계산
- **이용 준비:** 증빙서류·신청 기한·규정 출처·공식 예약 링크 제공
- **판정 구분:** 계산 완료·확인 필요·이용 불가 표시

AI는 조건만 추출하고, 금액은 SQLite 규정과 계산 모듈이 처리합니다. AI가 실패해도 직접 입력으로 사용할 수 있습니다.

> 요금은 참고용이며 실제 예약·결제·실시간 잔여석 조회는 제공하지 않습니다. 화명 축구 주간·야간은 별도 등록 항목입니다. 무료 호스팅으로 첫 접속이 늦을 수 있습니다.

## 기술

React · Vite · JavaScript / Python 3.13 · FastAPI / SQLite / Gemini API / Docker · Render · GitHub Actions

## 실행

Python 3.13과 Node.js 24/npm이 필요합니다. **Windows PowerShell** 기준입니다.

```powershell
git clone https://github.com/GGS126/busan-public-facility.git
cd busan-public-facility
py -3.13 -m venv .venv
.\.venv\Scripts\python.exe -m pip install -r backend/requirements.txt
npm ci --prefix frontend
npm run build --prefix frontend
.\.venv\Scripts\python.exe scripts/start_service.py
```

브라우저에서 **http://127.0.0.1:8000**을 엽니다. DB는 없을 때 자동 생성하며 종료는 `Ctrl+C`입니다.

직접 입력·검색·비교는 키 없이 동작합니다. 자연어 입력에만 서버 환경변수 `GEMINI_API_KEY`가 필요합니다. 위 시작 명령은 `.env`를 자동으로 읽지 않습니다.

[상세 실행·검사 방법 및 macOS/Linux 안내](docs/공통%20실행%20및%20검사%20안내.md) · [Docker·배포 안내](docs/배포%20및%20시연%20안내.md)

## 검증·문서

백엔드 **417개**·DB **18개**·프론트 **80개**, 린트·빌드 및 Windows·Ubuntu CI를 통과했습니다. 공식 정답 35건은 백엔드 검사에 포함됩니다.

[설계·UML](docs/SDD_최종.md) · [테스트 결과와 검증 한계](docs/테스트결과서_최종.md) · [최종 PDF 4종](docs/final/) · [CI 결과](https://github.com/GGS126/busan-public-facility/actions)

## 팀원

소프트웨어공학 02분반 5팀

| 팀원 | 담당 |
|---|---|
| 김규성 | AI·검색 연동, CI·배포·통합 검증, 계획서·테스트결과서 취합 |
| 왕연호 | DB·공식 규정 데이터와 검증, 요구사항분석서 |
| 김승일 | 입력·검색·비교·감면·취소 환불 UI, 화면·사용 흐름 |
| 배승환 | API·규칙 엔진·DB 어댑터, 계산·예외 테스트, 설계서 |
