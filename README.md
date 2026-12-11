# MSC KOREA | BBK · OOG Booking & Control Tower

Firebase Realtime Database(`https://msc-oog-e48d3-default-rtdb.firebaseio.com`)와 연동되는 **화주용 북킹 입력 포털** 및 **선사(MSC KOREA Trade/CS/PM)용 통합 관제 웹사이트**입니다.

## 1. 두 개의 독립 웹사이트 구조

1. **화주 전용 포털 (`index.html`)**
   - 이메일로 전달받은 **GPC 넘버(예: `GPSKRB123`)** 를 입력하여 본인 건만 입력·수정·조회 (타 화주 정보 열람 불가).
   - `?gpc=GPSKRB123` 쿼리 파라미터로 바로 접속 가능.
   - **BBK** (FR 갯수, 화물 제원, 중량, SLOT KILL) 및 **OOG** (`20FR/20HF`, `40FR/40HF`, `20OT`, `40OT`, L/W/H cm, 무게 Ton) 입력.
   - 선사가 Firebase에 저장한 장비 기본 사이즈와 실시간 비교하여 **IG / OH / OW / FV** 및 **BASE / KILL / TOTAL TEU** 자동 계산 및 2D 도면 미리보기 제공.

2. **선사 전용 통합 관제 (`carrier.html`)**
   - 모든 화주의 최신 북킹 정보를 **서비스 / 선박 / 날짜(ETD)별**로 자동 그룹화하여 실시간 조회.
   - 화주가 수정한 항목은 **빨간색 강조 표시**로 즉시 확인 가능하며, **변경 이력(History)** 모달에서 변경 전/후 값과 수정 시간을 모두 확인 가능.
   - 확인 후 **확인완료** 버튼으로 강조 표시 해제.
   - **장비 기본 사이즈 설정** 탭에서 `20FR/20HF`, `40FR/40HF`, `20OT`, `40OT`의 기본 치수(L/W/H/Weight)를 수정하면 Firebase를 통해 화주 포털에 즉시 반영.
   - CSV 내보내기, GPC 사전 발급 및 화주 링크 복사 지원.

## 2. OOG Slot Kill 계산 규칙

| 장비 | Base TEU | OH (높이 초과) | OW (폭/길이 초과) | FV (높이 + 폭/길이 초과) |
| :--- | :---: | :---: | :---: | :---: |
| **20ft (`20FR/20HF`, `20OT`)** | 1 TEU | +1 TEU (총 2) | +2 TEU (총 3) | +5 TEU (총 6) |
| **40ft (`40FR/40HF`, `40OT`)** | 2 TEU | +2 TEU (총 4) | +4 TEU (총 6) | +10 TEU (총 12) |

## 3. 로컬 실행 방법

```bash
npm install
npm run dev
```

- 화주 포털: `http://localhost:5173/`
- 선사 관제 포털: `http://localhost:5173/carrier.html`

## 4. Firebase Realtime Database 규칙 안내

Firebase 콘솔 → Realtime Database → **규칙(Rules)** 탭에서 `bookings` 및 `settings` 경로에 대한 읽기/쓰기 권한이 허용되어 있는지 확인해 주세요.
